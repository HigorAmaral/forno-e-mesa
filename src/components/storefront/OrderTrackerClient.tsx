"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  QrCode,
  RefreshCw,
  Star,
  Store,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppLink,
  DELIVERY_STATUS_LABELS,
  formatBRL,
  getDeliveryFlow,
  paymentMethodLabel,
  type DeliveryStatus,
} from "@/lib/domain";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { OrderDto, StoreSettingsDto } from "@/lib/types";

const STEP_ICONS: Record<DeliveryStatus, typeof Clock> = {
  AGUARDANDO_CONFIRMACAO: Clock,
  CONFIRMADO: CheckCircle2,
  EM_PREPARO: ChefHat,
  PRONTO: Package,
  SAIU_ENTREGA: Bike,
  ENTREGUE: CheckCircle2,
  CANCELADO: XCircle,
};

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, secondsLeft);
  const mm = String(Math.floor(safe / 60)).padStart(2, "0");
  const ss = String(safe % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function formatPaidAtBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export function OrderTrackerClient({
  initialOrder,
  token,
  pixQrDataUrl,
  storeSettings,
  paymentReturnStatus,
}: {
  initialOrder: OrderDto;
  token: string;
  pixQrDataUrl: string | null;
  storeSettings: StoreSettingsDto;
  paymentReturnStatus?: string | null;
}) {
  const [order, setOrder] = useState<OrderDto>(initialOrder);
  const [copiedPix, setCopiedPix] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pixSecondsLeft, setPixSecondsLeft] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewErr, setReviewErr] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [pageUrl, setPageUrl] = useState<string | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPageUrl(window.location.href);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const isPickup = order.channel === "RETIRADA";
  const current = (order.deliveryStatus ?? "AGUARDANDO_CONFIRMACAO") as DeliveryStatus;
  const isFinished = current === "ENTREGUE" || current === "CANCELADO";
  const flow = getDeliveryFlow(isPickup);
  const currentIdx = flow.indexOf(current);
  const isPaid = order.paymentStatus === "PAGO";
  const isOnline = order.paymentTiming === "ONLINE";
  const isMercadoPago = order.gatewayProvider === "MERCADO_PAGO";

  const refreshOrder = useCallback(async () => {
    const res = await fetch(
      `/api/orders/track?code=${encodeURIComponent(order.code)}&t=${encodeURIComponent(token)}`,
      { cache: "no-store" },
    );
    if (res.ok) {
      const json = await res.json();
      if (json.order) setOrder(json.order as OrderDto);
    }
  }, [order.code, token]);

  const syncPayment = useCallback(
    async (silent = false) => {
      if (!silent) {
        setSyncBusy(true);
        setSyncMsg(null);
      }
      try {
        const res = await fetch("/api/payments/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: order.code, token }),
        });
        const json = await res.json();
        if (res.ok && json.order) {
          setOrder(json.order as OrderDto);
          if (!silent) {
            setSyncMsg(
              json.paid
                ? { ok: true, text: "Pagamento confirmado com sucesso!" }
                : { ok: false, text: "Ainda aguardando confirmação do banco. Tente novamente em instantes." },
            );
          }
        } else if (!silent) {
          setSyncMsg({ ok: false, text: json.error ?? "Não foi possível verificar agora." });
        }
      } catch {
        if (!silent) {
          setSyncMsg({ ok: false, text: "Erro de conexão ao verificar pagamento." });
        }
      } finally {
        if (!silent) setSyncBusy(false);
      }
    },
    [order.code, token],
  );

  // Live SSE updates
  useEffect(() => {
    if (isFinished) return;
    const es = new EventSource(
      `/api/events/order/${encodeURIComponent(order.code)}?t=${encodeURIComponent(token)}`,
    );
    es.addEventListener("connected", () => setLiveConnected(true));
    es.addEventListener("order-update", () => {
      void refreshOrder();
    });
    es.onerror = () => setLiveConnected(false);
    const poll = setInterval(() => {
      if (document.hidden) return;
      void refreshOrder();
    }, 15_000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [isFinished, order.code, token, refreshOrder]);

  // Client-only countdown for PIX expiration
  useEffect(() => {
    if (!order.pixExpiresAt || isPaid || current === "CANCELADO") {
      return;
    }
    const targetMs = new Date(order.pixExpiresAt).getTime();
    if (Number.isNaN(targetMs)) return;
    const tick = () => {
      setPixSecondsLeft(Math.max(0, Math.floor((targetMs - Date.now()) / 1000)));
    };
    const raf = requestAnimationFrame(tick);
    const timer = setInterval(tick, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, [order.pixExpiresAt, isPaid, current]);

  // Auto-sync Mercado Pago on return or every 8s while unpaid
  useEffect(() => {
    if (isPaid || current === "CANCELADO" || !isMercadoPago) return;
    if (paymentReturnStatus === "success" || paymentReturnStatus === "pending") {
      const t = setTimeout(() => {
        void syncPayment(true);
      }, 300);
      return () => clearTimeout(t);
    }
  }, [isPaid, current, isMercadoPago, paymentReturnStatus, syncPayment]);

  useEffect(() => {
    if (isPaid || current === "CANCELADO" || !isMercadoPago) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void syncPayment(true);
    }, 8_000);
    return () => clearInterval(timer);
  }, [isPaid, current, isMercadoPago, syncPayment]);

  function copyPix() {
    if (!order.pixPayload) return;
    void navigator.clipboard?.writeText(order.pixPayload);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2600);
  }

  async function handleReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewBusy(true);
    setReviewErr(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: order.code, token, rating, comment: comment.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReviewErr(json.error ?? "Erro ao enviar avaliação.");
        return;
      }
      setOrder((prev) => ({ ...prev, review: json.review }));
    } finally {
      setReviewBusy(false);
    }
  }

  const waMessage = buildOrderWhatsAppMessage({
    storeName: storeSettings.storeName,
    code: order.code,
    channel: order.channel,
    customerName: order.customerName,
    deliveryStatus: order.deliveryStatus,
    items: order.items.map((it) => ({
      qty: it.qty,
      productName: it.productName,
      totalPrice: it.totalPrice,
      modifiersText: it.modifiers.map((m) => m.optionName).join(", "),
      notes: it.notes,
    })),
    addressLine: order.deliveryAddress
      ? `${order.deliveryAddress}${order.deliveryNumber ? `, ${order.deliveryNumber}` : ""}`
      : null,
    neighborhood: order.deliveryNeighborhood,
    reference: order.deliveryReference,
    paymentMethod: order.paymentMethod,
    changeFor: order.changeFor,
    total: order.total,
    trackingUrl: pageUrl,
  });
  const waUrl = buildWhatsAppLink(storeSettings.whatsapp || storeSettings.phone, waMessage);

  const waPixProofUrl = buildWhatsAppLink(
    storeSettings.whatsapp || storeSettings.phone,
    [
      `Olá ${storeSettings.storeName}! Já realizei o pagamento PIX do pedido *${order.code}*.`,
      `• Valor: *${formatBRL(order.total)}*`,
      order.customerName ? `• Cliente: ${order.customerName}` : null,
      pageUrl ? `• Link do pedido: ${pageUrl}` : null,
      "Estou enviando o comprovante logo abaixo.",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-14">
      <header className="sticky top-0 z-20 border-b border-[var(--border-warm)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            <ArrowLeft className="h-4 w-4" />
            Voltar ao Cardápio
          </Link>
          <BrandLogo storeName={storeSettings.storeName} logoUrl={storeSettings.logoUrl} compact />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        {/* Return banner from Mercado Pago Checkout Pro */}
        {!isPaid && paymentReturnStatus === "pending" && (
          <div className="flex items-start gap-2 rounded-lg border border-[var(--accent-warning)]/30 bg-[var(--accent-warning-soft)] p-3.5 text-xs font-medium text-[var(--accent-warning)]">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Seu pagamento está em análise no Mercado Pago. Assim que aprovado, esta página será atualizada automaticamente.
            </span>
          </div>
        )}
        {!isPaid && paymentReturnStatus === "failure" && (
          <div className="flex items-start gap-2 rounded-lg border border-[var(--accent-danger)]/30 bg-[var(--accent-danger-soft)] p-3.5 text-xs font-medium text-[var(--accent-danger)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              O pagamento não foi concluído no Mercado Pago. Você pode tentar novamente abaixo.
            </span>
          </div>
        )}

        {/* Status Hero */}
        <section className="surface-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono-num text-xs font-semibold text-[var(--text-muted)]">
                Pedido {order.code} · {isPickup ? "Retirada" : "Entrega"}
              </p>
              <h1 className="mt-0.5 text-xl font-bold tracking-tight sm:text-2xl">
                {DELIVERY_STATUS_LABELS[current]}
              </h1>
              {order.cancelReason && (
                <p className="mt-1 text-sm font-semibold text-[var(--accent-danger)]">
                  Motivo: {order.cancelReason}
                </p>
              )}
            </div>
            <div className="text-right">
              {!isFinished && (
                <span className="badge bg-[var(--accent-success-soft)] text-[var(--accent-success)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-success)]" />
                  {liveConnected ? "Ao vivo" : "Atualizando"}
                </span>
              )}
              {order.estimatedMinutes && !isFinished && (
                <p className="font-mono-num mt-1.5 text-xs text-[var(--text-secondary)]">
                  Previsão: ~{order.estimatedMinutes} min
                </p>
              )}
            </div>
          </div>

          {/* Stepper */}
          {current !== "CANCELADO" && (
            <div className="grid gap-2 pt-2 sm:grid-cols-6">
              {flow.map((stepStatus, idx) => {
                const Icon = STEP_ICONS[stepStatus];
                const done = idx < currentIdx;
                const active = idx === currentIdx;
                return (
                  <div
                    key={stepStatus}
                    className={`flex items-center gap-2 rounded-lg border border-l-4 p-2.5 sm:flex-col sm:border-l sm:border-t-[3px] sm:text-center ${
                      active
                        ? "border-[var(--border-warm)] border-l-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)] sm:border-l-[var(--border-warm)] sm:border-t-[var(--accent-primary)]"
                        : done
                          ? "border-[var(--border-warm)] border-l-[var(--accent-success)] bg-[var(--bg-surface)] text-[var(--accent-success)] sm:border-l-[var(--border-warm)] sm:border-t-[var(--accent-success)]"
                          : "border-[var(--border-warm)] border-l-[var(--border-strong)] bg-[var(--bg-elevated)]/40 text-[var(--text-muted)] sm:border-l-[var(--border-warm)] sm:border-t-[var(--border-strong)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="text-[11px] font-semibold leading-tight">
                      {DELIVERY_STATUS_LABELS[stepStatus]}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary w-full py-2.5 text-xs text-[var(--accent-success)]"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar resumo / falar com a loja no WhatsApp
            </a>
          )}
        </section>

        {/* PAYMENT STATE 1: CONFIRMED PAID */}
        {isPaid && current !== "CANCELADO" && (
          <section className="surface-card flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-[var(--accent-success)] p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-success-soft)] text-[var(--accent-success)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Pagamento confirmado
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {paymentMethodLabel(order.paymentMethod)}
                  {isMercadoPago ? " · Mercado Pago" : " · Confirmado pela loja"}
                  {order.paidAt ? ` · ${formatPaidAtBR(order.paidAt)}` : ""}
                </p>
              </div>
            </div>
            <span className="font-mono-num text-base font-bold text-[var(--accent-success)]">
              {formatBRL(order.total)}
            </span>
          </section>
        )}

        {/* PAYMENT STATE 2: ONLINE PIX PENDING */}
        {!isPaid &&
          current !== "CANCELADO" &&
          order.paymentMethod === "PIX" &&
          order.pixPayload && (
            <section className="surface-card space-y-4 border-l-4 border-l-[var(--accent-primary)] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                    <QrCode className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">Pague com PIX Instantâneo</h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Valor exato: <strong className="font-mono-num">{formatBRL(order.total)}</strong> ·{" "}
                      {isMercadoPago
                        ? "Confirmação automática via Mercado Pago"
                        : `Recebedor: ${storeSettings.pixMerchantName}`}
                    </p>
                  </div>
                </div>

                {pixSecondsLeft !== null && (
                  <span
                    className={`font-mono-num badge ${
                      pixSecondsLeft <= 300
                        ? "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                        : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    {pixSecondsLeft > 0 ? `Expira em ${formatCountdown(pixSecondsLeft)}` : "Código expirado"}
                  </span>
                )}
              </div>

              <div className="flex flex-col items-center gap-4 sm:flex-row">
                {pixQrDataUrl && (
                  <div className="shrink-0 rounded-lg border border-[var(--border-warm)] bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pixQrDataUrl}
                      alt={`QR Code PIX do pedido ${order.code}`}
                      className="h-44 w-44"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Escaneie o QR Code no aplicativo do seu banco ou copie o código PIX Copia e Cola abaixo:
                  </p>
                  <div className="font-mono break-all rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-2.5 text-[11px] text-[var(--text-secondary)]">
                    {order.pixPayload}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={copyPix}
                      className="btn-primary h-10 flex-1 px-4 text-xs sm:flex-none"
                    >
                      {copiedPix ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedPix ? "Código PIX copiado!" : "Copiar PIX Copia e Cola"}
                    </button>

                    {isMercadoPago ? (
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={() => void syncPayment(false)}
                        className="btn-secondary h-10 flex-1 px-4 text-xs sm:flex-none"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? "animate-spin" : ""}`} />
                        {syncBusy ? "Verificando..." : "Verificar pagamento agora"}
                      </button>
                    ) : (
                      waPixProofUrl && (
                        <a
                          href={waPixProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary h-10 flex-1 px-4 text-xs text-[var(--accent-success)] sm:flex-none"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Já paguei — Enviar comprovante no WhatsApp
                        </a>
                      )
                    )}
                  </div>
                  {syncMsg && (
                    <p
                      className={`text-xs font-medium ${
                        syncMsg.ok ? "text-[var(--accent-success)]" : "text-[var(--accent-warning)]"
                      }`}
                    >
                      {syncMsg.text}
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

        {/* PAYMENT STATE 3: ONLINE CARD CHECKOUT PRO PENDING */}
        {!isPaid &&
          current !== "CANCELADO" &&
          order.paymentMethod !== "PIX" &&
          order.gatewayCheckoutUrl && (
            <section className="surface-card space-y-4 border-l-4 border-l-[var(--accent-primary)] p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Finalize o pagamento com cartão</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Total: <strong className="font-mono-num">{formatBRL(order.total)}</strong> · Ambiente seguro Mercado Pago
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={order.gatewayCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary h-10 flex-1 px-5 text-xs sm:flex-none"
                >
                  <ExternalLink className="h-4 w-4" />
                  Pagar com Cartão no Mercado Pago
                </a>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => void syncPayment(false)}
                  className="btn-secondary h-10 px-4 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? "animate-spin" : ""}`} />
                  {syncBusy ? "Verificando..." : "Verificar pagamento"}
                </button>
              </div>
              {syncMsg && (
                <p
                  className={`text-xs font-medium ${
                    syncMsg.ok ? "text-[var(--accent-success)]" : "text-[var(--accent-warning)]"
                  }`}
                >
                  {syncMsg.text}
                </p>
              )}
            </section>
          )}

        {/* PAYMENT STATE 4: PAY ON DELIVERY / PICKUP */}
        {!isPaid && current !== "CANCELADO" && !isOnline && (
          <section className="surface-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {order.paymentMethod === "DINHEIRO" || order.paymentMethod === "VALE_REFEICAO" ? (
                  <Wallet className="h-4 w-4" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold">
                  Pagamento na {isPickup ? "retirada" : "entrega"}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Forma escolhida: <strong>{paymentMethodLabel(order.paymentMethod)}</strong>
                  {order.paymentMethod === "DINHEIRO" && order.changeFor && order.changeFor > 0
                    ? ` · Troco para ${formatBRL(order.changeFor)} (levar ${formatBRL(Math.max(0, order.changeFor - order.total))})`
                    : ""}
                </p>
              </div>
            </div>
            <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              {formatBRL(order.total)}
            </span>
          </section>
        )}

        {/* Order Details */}
        <section className="surface-card space-y-4 p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold">Resumo do Pedido</h2>
          <div className="divide-y divide-[var(--border-warm)]">
            {order.items.map((it) => (
              <div key={it.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-semibold">
                    {it.qty}× {it.productName}
                  </p>
                  {it.modifiers.length > 0 && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      + {it.modifiers.map((m) => m.optionName).join(", ")}
                    </p>
                  )}
                  {it.notes && <p className="text-xs italic text-[var(--text-muted)]">Obs: {it.notes}</p>}
                </div>
                <span className="font-mono-num font-bold">{formatBRL(it.totalPrice)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1 border-t border-[var(--border-warm)] pt-3 text-xs">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Subtotal</span>
              <span className="font-mono-num">{formatBRL(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between font-semibold text-[var(--accent-success)]">
                <span>Desconto{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                <span className="font-mono-num">-{formatBRL(order.discount)}</span>
              </div>
            )}
            {order.deliveryFee > 0 && (
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Taxa de entrega</span>
                <span className="font-mono-num">{formatBRL(order.deliveryFee)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[var(--border-warm)] pt-2 text-base font-bold">
              <span>Total</span>
              <span className="font-mono-num text-[var(--accent-primary)]">
                {formatBRL(order.total)}
              </span>
            </div>
          </div>

          <div className="grid gap-2 rounded-xl bg-[var(--bg-elevated)] p-3.5 text-xs sm:grid-cols-2">
            <div className="flex items-start gap-2">
              {isPickup ? (
                <Store className="mt-0.5 h-4 w-4 text-[var(--accent-primary)]" />
              ) : (
                <MapPin className="mt-0.5 h-4 w-4 text-[var(--accent-primary)]" />
              )}
              <div>
                <p className="font-bold">{isPickup ? "Retirada na loja" : "Endereço de entrega"}</p>
                <p className="text-[var(--text-secondary)]">
                  {isPickup
                    ? storeSettings.address
                    : `${order.deliveryAddress ?? ""}${order.deliveryNumber ? `, ${order.deliveryNumber}` : ""} — ${order.deliveryNeighborhood ?? ""}`}
                </p>
              </div>
            </div>
            <div>
              <p className="font-bold">Pagamento</p>
              <p className="text-[var(--text-secondary)]">
                {paymentMethodLabel(order.paymentMethod)} · {order.paymentStatus}
                {order.courierName ? ` · Entregador: ${order.courierName}` : ""}
              </p>
            </div>
          </div>
        </section>

        {/* Timeline */}
        {order.events && order.events.length > 0 && (
          <section className="surface-card space-y-3 p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">Histórico em Tempo Real</h2>
            <ol className="space-y-2.5 border-l-2 border-[var(--border-warm)] pl-4">
              {order.events.map((ev) => (
                <li key={ev.id} className="text-xs">
                  <p className="font-bold text-[var(--text-primary)]">{ev.label}</p>
                  <p className="text-[var(--text-muted)]">
                    {new Date(ev.createdAt).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "America/Sao_Paulo",
                    })}{" "}
                    · {ev.actorName}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Review */}
        {current === "ENTREGUE" && (
          <section className="surface-card space-y-3 p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">Avalie sua experiência</h2>
            {order.review ? (
              <div className="space-y-1.5 text-sm">
                <div className="flex gap-0.5 text-amber-500">
                  {Array.from({ length: order.review.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                {order.review.comment && <p>“{order.review.comment}”</p>}
                <p className="text-xs font-semibold text-[var(--accent-success)]">
                  Obrigado pela sua avaliação!
                </p>
              </div>
            ) : (
              <form onSubmit={handleReview} className="space-y-3">
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className="rounded-lg border border-[var(--border-warm)] p-2 hover:border-amber-400"
                      aria-label={`${n} estrelas`}
                    >
                      <Star
                        className={`h-5 w-5 ${
                          n <= rating ? "fill-amber-400 text-amber-400" : "text-[var(--text-muted)]"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={2}
                  placeholder="Conte como foi seu pedido (opcional)"
                  className="input-field"
                />
                {reviewErr && <p className="text-xs text-[var(--accent-danger)]">{reviewErr}</p>}
                <button type="submit" disabled={reviewBusy} className="btn-primary h-10 px-5 text-xs">
                  {reviewBusy ? "Enviando..." : "Enviar Avaliação"}
                </button>
              </form>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
