"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  MessageCircle,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import {
  buildWhatsAppLink,
  channelLabel,
  DELIVERY_STATUS_LABELS,
  formatBRL,
  minutesSince,
  nextDeliveryStatus,
  paymentMethodLabel,
  type DeliveryStatus,
} from "@/lib/domain";
import { ReceiptPrintModal } from "@/components/ui/ReceiptPrintModal";
import type { CourierDto, DeliveryZoneDto, OrderDto, StoreSettingsDto } from "@/lib/types";

type ConfirmMethod = "PIX" | "CREDITO" | "DEBITO" | "VALE_REFEICAO" | "DINHEIRO";

function formatOrderPaymentBadge(o: OrderDto): { text: string; className: string } {
  if (o.paymentStatus === "PAGO") {
    return {
      text:
        o.gatewayProvider === "MERCADO_PAGO"
          ? `Pago Online · ${paymentMethodLabel(o.paymentMethod)}`
          : `Pago · ${paymentMethodLabel(o.paymentMethod)}`,
      className: "bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
    };
  }
  if (o.paymentTiming === "ONLINE") {
    if (o.paymentMethod === "PIX") {
      return {
        text:
          o.gatewayProvider === "MERCADO_PAGO"
            ? "PIX MP · Pendente"
            : "PIX Online · Pendente",
        className: "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]",
      };
    }
    return {
      text: "Cartão Online · Pendente",
      className: "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]",
    };
  }
  if (o.paymentMethod === "DINHEIRO" && o.changeFor && o.changeFor > 0) {
    return {
      text: `Dinheiro · Troco p/ ${formatBRL(o.changeFor)}`,
      className: "bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
    };
  }
  return {
    text: `Na entrega: ${paymentMethodLabel(o.paymentMethod)}`,
    className: "bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  };
}

export function OrdersManagerClient({
  initialOrders,
  initialZones,
  initialCouriers,
  storeSettings,
  canManageConfig,
}: {
  initialOrders: OrderDto[];
  initialZones: DeliveryZoneDto[];
  initialCouriers: CourierDto[];
  storeSettings: StoreSettingsDto;
  canManageConfig: boolean;
}) {
  const [orders, setOrders] = useState<OrderDto[]>(initialOrders);
  const [zones, setZones] = useState<DeliveryZoneDto[]>(initialZones);
  const [couriers, setCouriers] = useState<CourierDto[]>(initialCouriers);
  const [tab, setTab] = useState<"BOARD" | "HISTORY" | "ZONES" | "COURIERS">("BOARD");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [courierChoice, setCourierChoice] = useState<Record<number, number>>({});
  const [receiptOrder, setReceiptOrder] = useState<OrderDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<OrderDto | null>(null);
  const [rejectReason, setRejectReason] = useState("Produto em falta no momento");
  const [payTarget, setPayTarget] = useState<OrderDto | null>(null);
  const [payMethod, setPayMethod] = useState<ConfirmMethod>("PIX");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const [newZone, setNewZone] = useState({ name: "", fee: "6", courierPayout: "5", etaMinutes: "35", minOrder: "25" });
  const [newCourier, setNewCourier] = useState({ name: "", phone: "", vehicle: "MOTO", plate: "", defaultFee: "6" });

  const flash = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const refresh = useCallback(async () => {
    const [ordRes, zRes, cRes] = await Promise.all([
      fetch("/api/admin/orders?take=150", { cache: "no-store" }),
      fetch("/api/admin/delivery/zones", { cache: "no-store" }),
      fetch("/api/admin/delivery/couriers", { cache: "no-store" }),
    ]);
    if (ordRes.ok) {
      const j = await ordRes.json();
      setOrders(j.orders ?? []);
    }
    if (zRes.ok) {
      const j = await zRes.json();
      setZones(j.zones ?? []);
    }
    if (cRes.ok) {
      const j = await cRes.json();
      setCouriers(j.couriers ?? []);
    }
  }, []);

  useEffect(() => {
    const onSse = () => void refresh();
    window.addEventListener("fm-sse-update", onSse);
    const poll = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 15_000);
    return () => {
      window.removeEventListener("fm-sse-update", onSse);
      clearInterval(poll);
    };
  }, [refresh]);

  const deliveryOrders = useMemo(
    () => orders.filter((o) => o.channel === "DELIVERY" || o.channel === "RETIRADA"),
    [orders],
  );
  const awaiting = deliveryOrders.filter(
    (o) => o.deliveryStatus === "AGUARDANDO_CONFIRMACAO" && o.status !== "CANCELADO",
  );
  const confirmed = deliveryOrders.filter((o) => o.deliveryStatus === "CONFIRMADO");
  const preparing = deliveryOrders.filter((o) => o.deliveryStatus === "EM_PREPARO");
  const ready = deliveryOrders.filter((o) => o.deliveryStatus === "PRONTO");
  const out = deliveryOrders.filter((o) => o.deliveryStatus === "SAIU_ENTREGA");

  async function patchOrder(orderId: number, payload: Record<string, unknown>, okMsg: string) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        flash(false, json.error ?? "Erro ao atualizar pedido.");
        return;
      }
      flash(true, okMsg);
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  function openConfirmPayment(order: OrderDto) {
    const validMethods: ConfirmMethod[] = ["PIX", "CREDITO", "DEBITO", "VALE_REFEICAO", "DINHEIRO"];
    const candidate = order.paymentMethod as ConfirmMethod;
    setPayMethod(validMethods.includes(candidate) ? candidate : "PIX");
    setPayTarget(order);
  }

  async function confirmPayment() {
    if (!payTarget) return;
    setBusyId(payTarget.id);
    try {
      const res = await fetch(`/api/admin/orders/${payTarget.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod: payMethod }),
      });
      const json = await res.json();
      if (!res.ok) {
        flash(false, json.error ?? "Erro ao registrar pagamento.");
        return;
      }
      flash(true, `Pagamento de ${payTarget.code} confirmado (${paymentMethodLabel(payMethod)}).`);
      setPayTarget(null);
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function syncGatewayPayment(order: OrderDto) {
    setBusyId(order.id);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/sync-payment`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        flash(false, json.error ?? "Erro ao sincronizar Mercado Pago.");
        return;
      }
      flash(
        Boolean(json.paid),
        json.paid
          ? `Mercado Pago confirmou o pagamento de ${order.code}!`
          : `Status Mercado Pago de ${order.code}: ${json.gatewayStatus ?? "pendente"}.`,
      );
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function addZone(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/delivery/zones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newZone.name,
        fee: Number(newZone.fee) || 0,
        courierPayout: Number(newZone.courierPayout) || 0,
        etaMinutes: Number(newZone.etaMinutes) || 30,
        minOrder: Number(newZone.minOrder) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      flash(false, json.error ?? "Erro ao criar região.");
      return;
    }
    setNewZone({ name: "", fee: "6", courierPayout: "5", etaMinutes: "35", minOrder: "25" });
    flash(true, "Região adicionada.");
    await refresh();
  }

  async function copyCourierLink(courierId: number, regenerate: boolean) {
    const res = await fetch("/api/admin/delivery/couriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "PORTAL_LINK", courierId, regenerate }),
    });
    if (!res.ok) return;
    const j = await res.json();
    const url = `${window.location.origin}${j.path}`;
    try {
      await navigator.clipboard.writeText(url);
      window.alert(`Link do motoboy copiado${regenerate ? " (o link anterior foi invalidado)" : ""}:\n${url}`);
    } catch {
      window.prompt("Copie o link do motoboy:", url);
    }
  }

  async function emitNfce(orderId: number) {
    const res = await fetch("/api/admin/orders/fiscal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId }),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; number?: string; error?: string };
    if (res.ok && j.ok) {
      window.alert(`NFC-e emitida com sucesso! Número: ${j.number ?? "OK"}`);
      await refresh();
    } else {
      window.alert(j.error ?? "Não foi possível emitir a NFC-e.");
    }
  }

  async function addCourier(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/delivery/couriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newCourier,
        defaultFee: Number(newCourier.defaultFee) || 5,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      flash(false, json.error ?? "Erro ao cadastrar entregador.");
      return;
    }
    setNewCourier({ name: "", phone: "", vehicle: "MOTO", plate: "", defaultFee: "6" });
    flash(true, "Entregador cadastrado.");
    await refresh();
  }

  function renderOrderCard(o: OrderDto) {
    const isPickup = o.channel === "RETIRADA";
    const next = nextDeliveryStatus(o.deliveryStatus, isPickup);
    const needsCourier = next === "SAIU_ENTREGA";
    const chosenCourierId = courierChoice[o.id] ?? o.courierId ?? couriers[0]?.id ?? 0;
    const elapsed = minutesSince(o.createdAt);
    const payBadge = formatOrderPaymentBadge(o);
    const wa = buildWhatsAppLink(
      o.customerPhone,
      `Olá ${o.customerName ?? ""}! Seu pedido ${o.code} está com status: ${DELIVERY_STATUS_LABELS[(o.deliveryStatus ?? "CONFIRMADO") as DeliveryStatus]}.`,
    );

    return (
      <article key={o.id} className="surface-card space-y-2.5 p-3.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono-num text-sm font-bold">{o.code}</p>
            <p className="font-semibold text-[var(--text-primary)]">{o.customerName}</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {isPickup ? "Retirada" : o.deliveryNeighborhood ?? "Delivery"} · {elapsed} min
            </p>
          </div>
          <span className={`badge ${payBadge.className}`}>
            {payBadge.text}
          </span>
        </div>

        <ul className="space-y-1 border-y border-[var(--border-warm)] py-2 text-[11px] text-[var(--text-secondary)]">
          {o.items.map((it) => (
            <li key={it.id}>
              <strong>{it.qty}×</strong> {it.productName}
              {it.modifiers.length > 0 && (
                <span className="text-[var(--text-muted)]"> ({it.modifiers.map((m) => m.optionName).join(", ")})</span>
              )}
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between">
          <span className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
            {formatBRL(o.total)}
          </span>
          <div className="flex gap-1">
            {o.paymentStatus !== "PAGO" && o.gatewayProvider === "MERCADO_PAGO" && (
              <button
                type="button"
                disabled={busyId === o.id}
                onClick={() => syncGatewayPayment(o)}
                className="btn-secondary h-7 w-7 p-0"
                title="Sincronizar Mercado Pago"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busyId === o.id ? "animate-spin" : ""}`} />
              </button>
            )}
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary h-7 w-7 p-0 text-[var(--accent-success)]"
                title="WhatsApp"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setReceiptOrder(o)}
              className="btn-secondary h-7 w-7 p-0"
              title="Imprimir 80mm"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {needsCourier && (
          <select
            value={chosenCourierId}
            onChange={(e) => setCourierChoice((prev) => ({ ...prev, [o.id]: Number(e.target.value) }))}
            className="input-field py-1.5 text-xs"
          >
            {couriers.filter((c) => c.isActive).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.vehicle})
              </option>
            ))}
          </select>
        )}

        <div className="flex flex-wrap gap-1.5">
          {o.paymentStatus !== "PAGO" && (
            <button
              type="button"
              disabled={busyId === o.id}
              onClick={() => openConfirmPayment(o)}
              className="btn-secondary flex-1 py-1.5 text-[11px]"
            >
              Confirmar Pago
            </button>
          )}
          {next && (
            <button
              type="button"
              disabled={busyId === o.id}
              onClick={() =>
                patchOrder(
                  o.id,
                  {
                    action: "DELIVERY_STATUS",
                    advance: true,
                    ...(needsCourier && chosenCourierId ? { courierId: chosenCourierId } : {}),
                  },
                  `${o.code} → ${DELIVERY_STATUS_LABELS[next]}`,
                )
              }
              className="btn-primary flex-1 py-1.5 text-[11px]"
            >
              {next === "EM_PREPARO"
                ? "Preparar"
                : next === "PRONTO"
                  ? "Pronto"
                  : next === "SAIU_ENTREGA"
                    ? "Despachar"
                    : "Entregue"}
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Gestor de Pedidos</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Aceite em tempo real, conciliação de pagamentos, despacho por entregador e impressão 80mm.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-1">
          {[
            { id: "BOARD", label: `Ao vivo (${deliveryOrders.filter((o) => !["ENTREGUE", "CANCELADO"].includes(o.deliveryStatus ?? "")).length})` },
            { id: "HISTORY", label: `Histórico (${orders.length})` },
            { id: "ZONES", label: "Bairros & Taxas" },
            { id: "COURIERS", label: "Entregadores" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                tab === t.id ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm" : "text-[var(--text-secondary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold ${
            toast.ok
              ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
              : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
          }`}
        >
          {toast.text}
        </div>
      )}

      {tab === "BOARD" && (
        <div className="space-y-6">
          {/* Highlighted Awaiting Confirmation Queue */}
          {awaiting.length > 0 && (
            <section className="rounded-2xl border-2 border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/50 p-4">
              <h2 className="font-display mb-3 flex items-center gap-2 text-lg font-bold text-[var(--accent-primary)]">
                <Clock className="h-5 w-5" />
                Aguardando Confirmação ({awaiting.length})
              </h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {awaiting.map((o) => {
                  const payBadge = formatOrderPaymentBadge(o);
                  return (
                    <div key={o.id} className="surface-card space-y-2.5 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-num text-sm font-bold">{o.code}</span>
                        <span className={`badge ${payBadge.className}`}>{payBadge.text}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <p className="font-semibold">{o.customerName} · {o.customerPhone}</p>
                        <span className="font-mono-num font-bold text-[var(--accent-primary)]">
                          {formatBRL(o.total)}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {o.channel === "RETIRADA" ? "Retirada no balcão" : `${o.deliveryAddress ?? ""}, ${o.deliveryNumber ?? ""} (${o.deliveryNeighborhood ?? ""})`}
                      </p>
                      <ul className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                        {o.items.map((it) => (
                          <li key={it.id}>{it.qty}× {it.productName}</li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => patchOrder(o.id, { action: "ACCEPT" }, `${o.code} aceito e enviado para produção!`)}
                          className="btn-primary flex-1 py-2 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" /> Aceitar
                        </button>
                        {o.paymentStatus !== "PAGO" && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => openConfirmPayment(o)}
                            className="btn-secondary px-2.5 py-2 text-xs"
                            title="Confirmar pagamento"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => setRejectTarget(o)}
                          className="btn-secondary px-3 py-2 text-xs text-[var(--accent-danger)]"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Kanban */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { title: "Confirmados", icon: CheckCircle2, items: confirmed },
              { title: "Em Preparo", icon: Package, items: preparing },
              { title: "Prontos p/ Envio", icon: Truck, items: ready },
              { title: "Saiu para Entrega", icon: Bike, items: out },
            ].map((col) => (
              <div key={col.title} className="space-y-3 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-3">
                <div className="flex items-center justify-between px-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <col.icon className="h-4 w-4 text-[var(--accent-primary)]" />
                    {col.title}
                  </span>
                  <span className="font-mono-num badge bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    {col.items.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {col.items.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--text-muted)]">Nenhum pedido</p>
                  ) : (
                    col.items.map(renderOrderCard)
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "HISTORY" && (
        <div className="surface-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Canal</th>
                <th>Cliente</th>
                <th>Status</th>
                <th>Pagamento</th>
                <th>Total</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const payBadge = formatOrderPaymentBadge(o);
                return (
                  <tr key={o.id}>
                    <td className="font-mono-num font-bold">{o.code}</td>
                    <td>{channelLabel(o.channel)}</td>
                    <td>{o.customerName ?? "—"}</td>
                    <td>{o.deliveryStatus ? DELIVERY_STATUS_LABELS[o.deliveryStatus as DeliveryStatus] : o.status}</td>
                    <td>
                      <span className={`badge ${payBadge.className}`}>
                        {payBadge.text}
                      </span>
                    </td>
                    <td className="font-mono-num font-bold">{formatBRL(o.total)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {o.paymentStatus !== "PAGO" && o.status !== "CANCELADO" && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => openConfirmPayment(o)}
                            className="btn-primary h-7 px-2 text-[11px]"
                          >
                            Confirmar Pago
                          </button>
                        )}
                        {o.paymentStatus !== "PAGO" && o.gatewayProvider === "MERCADO_PAGO" && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => syncGatewayPayment(o)}
                            className="btn-secondary h-7 px-2 text-[11px]"
                            title="Sincronizar Mercado Pago"
                          >
                            <RefreshCw className="h-3 w-3" /> Sync MP
                          </button>
                        )}
                        <button type="button" onClick={() => setReceiptOrder(o)} className="btn-secondary h-7 px-2 text-[11px]">
                          <Printer className="h-3 w-3" /> Cupom
                        </button>
                        {o.paymentStatus === "PAGO" && o.fiscalStatus !== "EMITIDA" && (
                          <button type="button" onClick={() => void emitNfce(o.id)} className="btn-secondary h-7 px-2 text-[11px]">
                            NFC-e
                          </button>
                        )}
                        {o.fiscalStatus === "EMITIDA" && (
                          <span className="badge bg-[var(--accent-success-soft)] text-[var(--accent-success)] text-[10px]">
                            NFC-e {o.fiscalNumber ?? "OK"}
                          </span>
                        )}
                        {o.status !== "CANCELADO" && canManageConfig && (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Cancelar e estornar ${o.code}?`)) {
                                void patchOrder(o.id, { action: "CANCEL", reason: "Cancelado no histórico" }, `${o.code} cancelado com estorno.`);
                              }
                            }}
                            className="btn-secondary h-7 px-2 text-[11px] text-[var(--accent-danger)]"
                          >
                            <XCircle className="h-3 w-3" /> Estornar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === "ZONES" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="surface-card overflow-x-auto lg:col-span-2">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bairro</th>
                  <th>Taxa Cliente</th>
                  <th>Repasse Motoboy</th>
                  <th>ETA</th>
                  <th>Mínimo</th>
                  {canManageConfig && <th></th>}
                </tr>
              </thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id}>
                    <td className="font-bold">{z.name}</td>
                    <td className="font-mono-num">{formatBRL(z.fee)}</td>
                    <td className="font-mono-num text-[var(--text-secondary)]">{formatBRL(z.courierPayout)}</td>
                    <td className="font-mono-num">{z.etaMinutes} min</td>
                    <td className="font-mono-num">{formatBRL(z.minOrder)}</td>
                    {canManageConfig && (
                      <td>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/delivery/zones?id=${z.id}`, { method: "DELETE" });
                            await refresh();
                          }}
                          className="text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canManageConfig && (
            <form onSubmit={addZone} className="surface-card space-y-3 p-5">
              <h3 className="font-display text-lg font-bold">Nova Região</h3>
              <label className="field-label">Bairro<input required value={newZone.name} onChange={(e) => setNewZone({ ...newZone, name: e.target.value })} className="input-field normal-case font-normal" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="field-label">Taxa (R$)<input type="number" step="0.5" value={newZone.fee} onChange={(e) => setNewZone({ ...newZone, fee: e.target.value })} className="input-field font-mono-num" /></label>
                <label className="field-label">Repasse (R$)<input type="number" step="0.5" value={newZone.courierPayout} onChange={(e) => setNewZone({ ...newZone, courierPayout: e.target.value })} className="input-field font-mono-num" /></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="field-label">ETA (min)<input type="number" value={newZone.etaMinutes} onChange={(e) => setNewZone({ ...newZone, etaMinutes: e.target.value })} className="input-field font-mono-num" /></label>
                <label className="field-label">Mínimo (R$)<input type="number" step="1" value={newZone.minOrder} onChange={(e) => setNewZone({ ...newZone, minOrder: e.target.value })} className="input-field font-mono-num" /></label>
              </div>
              <button type="submit" className="btn-primary h-10 w-full text-xs"><Plus className="h-4 w-4" /> Cadastrar Região</button>
            </form>
          )}
        </div>
      )}

      {tab === "COURIERS" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="surface-card overflow-x-auto lg:col-span-2">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Telefone</th>
                  <th>Veículo</th>
                  <th>Taxa Padrão</th>
                  {canManageConfig && <th>App do motoboy</th>}
                </tr>
              </thead>
              <tbody>
                {couriers.map((c) => (
                  <tr key={c.id}>
                    <td className="font-bold">{c.name}</td>
                    <td className="font-mono-num">{c.phone}</td>
                    <td>{c.vehicle}{c.plate ? ` · ${c.plate}` : ""}</td>
                    <td className="font-mono-num">{formatBRL(c.defaultFee)}</td>
                    {canManageConfig && (
                      <td className="space-x-1 whitespace-nowrap">
                        <button type="button" onClick={() => copyCourierLink(c.id, false)} className="btn-secondary h-7 px-2 text-[11px]">Copiar link</button>
                        <button type="button" onClick={() => copyCourierLink(c.id, true)} className="btn-secondary h-7 px-2 text-[11px]" title="Invalida o link anterior">Novo link</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canManageConfig && (
            <form onSubmit={addCourier} className="surface-card space-y-3 p-5">
              <h3 className="font-display text-lg font-bold">Novo Entregador</h3>
              <label className="field-label">Nome<input required value={newCourier.name} onChange={(e) => setNewCourier({ ...newCourier, name: e.target.value })} className="input-field normal-case font-normal" /></label>
              <label className="field-label">WhatsApp<input required value={newCourier.phone} onChange={(e) => setNewCourier({ ...newCourier, phone: e.target.value })} className="input-field font-mono-num" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="field-label">Veículo<select value={newCourier.vehicle} onChange={(e) => setNewCourier({ ...newCourier, vehicle: e.target.value })} className="input-field"><option value="MOTO">Moto</option><option value="BIKE">Bike</option><option value="CARRO">Carro</option></select></label>
                <label className="field-label">Taxa (R$)<input type="number" step="0.5" value={newCourier.defaultFee} onChange={(e) => setNewCourier({ ...newCourier, defaultFee: e.target.value })} className="input-field font-mono-num" /></label>
              </div>
              <button type="submit" className="btn-primary h-10 w-full text-xs"><Plus className="h-4 w-4" /> Cadastrar Entregador</button>
            </form>
          )}
        </div>
      )}

      {/* Confirm Payment Modal */}
      {payTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setPayTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Confirmar pagamento ${payTarget.code}`}
            className="surface-card animate-modal w-full max-w-sm space-y-4 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold">Confirmar Pagamento</h3>
                <p className="font-mono-num text-xs text-[var(--text-muted)]">
                  {payTarget.code} · {formatBRL(payTarget.total)}
                </p>
              </div>
              <button type="button" onClick={() => setPayTarget(null)} aria-label="Fechar" className="btn-secondary h-8 w-8 p-0">
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="field-label">
              Forma efetivamente recebida
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as ConfirmMethod)}
                className="input-field py-2 text-xs"
              >
                <option value="PIX">PIX</option>
                <option value="CREDITO">Cartão Crédito</option>
                <option value="DEBITO">Cartão Débito</option>
                <option value="VALE_REFEICAO">Vale Refeição</option>
                <option value="DINHEIRO">Dinheiro</option>
              </select>
            </label>

            <p className="text-[11px] text-[var(--text-secondary)]">
              O recebimento será lançado automaticamente no caixa aberto e os pontos de fidelidade serão creditados ao cliente.
            </p>

            <div className="flex gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="btn-secondary flex-1 py-2 text-xs">
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === payTarget.id}
                onClick={confirmPayment}
                className="btn-primary flex-1 py-2 text-xs"
              >
                <Check className="h-3.5 w-3.5" />
                {busyId === payTarget.id ? "Salvando..." : "Confirmar Recebimento"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs" onClick={() => setRejectTarget(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Recusar Pedido ${rejectTarget.code}`} className="surface-card animate-modal w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-lg font-bold">Recusar Pedido {rejectTarget.code}</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Estoque, insumos, pontos e cupom serão estornados automaticamente.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={2}
              className="input-field text-xs"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} className="btn-secondary flex-1 py-2 text-xs">Cancelar</button>
              <button
                type="button"
                onClick={async () => {
                  const target = rejectTarget;
                  setRejectTarget(null);
                  await patchOrder(target.id, { action: "REJECT", reason: rejectReason }, `${target.code} recusado e estornado.`);
                }}
                className="btn-primary flex-1 py-2 text-xs"
              >
                Confirmar Recusa
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptPrintModal
        order={receiptOrder}
        storeName={storeSettings.storeName}
        storeAddress={storeSettings.address}
        storePhone={storeSettings.phone}
        printBridgeUrl={storeSettings.printBridgeUrl}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
