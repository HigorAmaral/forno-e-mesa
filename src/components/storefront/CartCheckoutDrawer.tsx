"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import {
  calculateOrderTotals,
  evaluateCoupon,
  formatBRL,
  formatCep,
  formatPhoneBR,
  missingForMinimumOrder,
  resolveDeliveryFee,
} from "@/lib/domain";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { useCart } from "./CartContext";
import type {
  CustomerProfileDto,
  DeliveryZoneDto,
  PaymentGatewayStatusDto,
  PaymentTiming,
  ProductDto,
  PromoCouponDto,
  StoreSettingsDto,
} from "@/lib/types";

export function CartCheckoutDrawer({
  storeSettings,
  paymentGateway,
  zones,
  coupons,
  crossSellProducts,
  loggedCustomer,
}: {
  storeSettings: StoreSettingsDto;
  paymentGateway?: PaymentGatewayStatusDto;
  zones: DeliveryZoneDto[];
  coupons: PromoCouponDto[];
  crossSellProducts: ProductDto[];
  loggedCustomer: CustomerProfileDto | null;
}) {
  const router = useRouter();
  const {
    items,
    subtotal,
    mode,
    setMode,
    selectedZoneId,
    setSelectedZoneId,
    bagOpen,
    setBagOpen,
    updateQty,
    removeItem,
    addItem,
    clearCart,
  } = useCart();

  const [step, setStep] = useState<"BAG" | "CHECKOUT">("BAG");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [couponErr, setCouponErr] = useState<string | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(false);

  const defaultAddr = loggedCustomer?.addresses?.find((a) => a.isDefault) ?? loggedCustomer?.addresses?.[0] ?? null;
  const activeZoneId = selectedZoneId ?? defaultAddr?.zoneId ?? zones[0]?.id ?? null;
  const zone = useMemo(
    () => zones.find((z) => z.id === activeZoneId) ?? zones[0] ?? null,
    [zones, activeZoneId],
  );

  const [customerName, setCustomerName] = useState(loggedCustomer?.name ?? "");
  const [customerPhone, setCustomerPhone] = useState(loggedCustomer?.phone ?? "");
  const [zipCode, setZipCode] = useState(defaultAddr?.zipCode ?? "");
  const [address, setAddress] = useState(defaultAddr?.street ?? "");
  const [number, setNumber] = useState(defaultAddr?.number ?? "");
  const [complement, setComplement] = useState(defaultAddr?.complement ?? "");
  const [reference, setReference] = useState(defaultAddr?.reference ?? "");
  const [scheduleMode, setScheduleMode] = useState<"NOW" | "SCHEDULED">("NOW");
  const [scheduledTime, setScheduledTime] = useState("19:00");
  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>("ONLINE");
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDITO" | "DEBITO" | "VALE_REFEICAO" | "DINHEIRO">("PIX");
  const [changeFor, setChangeFor] = useState("");
  const [notes, setNotes] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bagOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBagOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bagOpen, setBagOpen]);

  const appliedCouponObj = useMemo(
    () => coupons.find((c) => c.code.toUpperCase() === appliedCouponCode.toUpperCase()) ?? null,
    [coupons, appliedCouponCode],
  );

  const couponEval = useMemo(() => {
    if (!appliedCouponCode) return null;
    return evaluateCoupon({
      coupon: appliedCouponObj,
      subtotal,
      channel: mode,
      isFirstOrder: loggedCustomer ? loggedCustomer.visitsCount === 0 : true,
    });
  }, [appliedCouponCode, appliedCouponObj, subtotal, mode, loggedCustomer]);

  const canRedeem = Boolean(
    loggedCustomer && loggedCustomer.loyaltyPoints >= storeSettings.loyaltyRedeemPoints,
  );
  const loyaltyDiscount = canRedeem && redeemPoints ? storeSettings.loyaltyRedeemValue : 0;
  const totalDiscount = (couponEval?.valid ? couponEval.discount : 0) + loyaltyDiscount;

  const netSubtotal = Math.max(0, subtotal - totalDiscount);
  const deliveryFee =
    mode === "DELIVERY" && zone
      ? couponEval?.valid && couponEval.freeDelivery
        ? 0
        : resolveDeliveryFee({
            zoneFee: zone.fee,
            subtotal: netSubtotal,
            freeAbove: storeSettings.freeDeliveryAbove,
          })
      : 0;

  const totals = calculateOrderTotals({
    items: items.map((it) => ({
      qty: it.qty,
      unitPrice: it.unitPrice,
      modifiersTotal: it.modifiersTotal,
    })),
    discount: totalDiscount,
    deliveryFee,
  });

  const missingMin =
    mode === "DELIVERY" && zone ? missingForMinimumOrder(subtotal, zone.minOrder) : 0;
  const freeAbovePct =
    storeSettings.freeDeliveryAbove > 0
      ? Math.min(100, Math.round((netSubtotal / storeSettings.freeDeliveryAbove) * 100))
      : 0;
  const remainingFree = Math.max(0, storeSettings.freeDeliveryAbove - netSubtotal);

  async function lookupCep() {
    const digits = zipCode.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`/api/cep/${digits}`);
      const json = await res.json();
      if (res.ok && json.street) {
        setAddress(json.street);
        if (json.neighborhood) {
          const matchedZone = zones.find((z) =>
            z.name.toLowerCase().includes(String(json.neighborhood).toLowerCase()) ||
            String(json.neighborhood).toLowerCase().includes(z.name.toLowerCase()),
          );
          if (matchedZone) setSelectedZoneId(matchedZone.id);
        }
      }
    } finally {
      setCepLoading(false);
    }
  }

  function applyCoupon(code: string) {
    const clean = code.trim().toUpperCase();
    const candidate = coupons.find((c) => c.code.toUpperCase() === clean);
    if (!candidate) {
      setCouponErr("Cupom não encontrado ou expirado.");
      return;
    }
    const ev = evaluateCoupon({
      coupon: candidate,
      subtotal,
      channel: mode,
      isFirstOrder: loggedCustomer ? loggedCustomer.visitsCount === 0 : true,
    });
    if (!ev.valid) {
      setCouponErr(ev.error ?? "Cupom inválido para este pedido.");
      return;
    }
    setCouponErr(null);
    setAppliedCouponCode(ev.code);
    setCouponInput(ev.code);
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (items.length === 0) return;
    if (missingMin > 0) {
      setError(`Faltam ${formatBRL(missingMin)} para atingir o pedido mínimo de ${zone?.name}.`);
      return;
    }
    const parsedChangeFor =
      paymentTiming === "ON_DELIVERY" && paymentMethod === "DINHEIRO" && changeFor.trim()
        ? Number(changeFor)
        : 0;
    if (parsedChangeFor > 0 && parsedChangeFor < totals.total) {
      setError(`O valor para troco deve ser maior ou igual ao total (${formatBRL(totals.total)}).`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: mode,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          redeemLoyaltyPoints: canRedeem && redeemPoints,
          couponCode: couponEval?.valid ? couponEval.code : undefined,
          scheduledFor: scheduleMode === "SCHEDULED" ? `Hoje às ${scheduledTime}` : undefined,
          paymentTiming,
          paymentMethod,
          notes: notes.trim() || undefined,
          delivery:
            mode === "DELIVERY" && zone
              ? {
                  zoneId: zone.id,
                  zipCode: zipCode.trim() || undefined,
                  address: address.trim(),
                  number: number.trim() || undefined,
                  complement: complement.trim() || undefined,
                  neighborhood: zone.name,
                  reference: reference.trim() || undefined,
                  changeFor: parsedChangeFor > 0 ? parsedChangeFor : undefined,
                }
              : undefined,
          items: items.map((it) => ({
            productId: it.productId,
            qty: it.qty,
            notes: it.notes || undefined,
            selectedOptionIds: it.selectedOptionIds,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível enviar o pedido.");
        return;
      }
      clearCart();
      setBagOpen(false);
      setStep("BAG");
      if (json.trackingUrl) {
        try {
          localStorage.setItem(
            "fm_last_order",
            JSON.stringify({ code: json.order.code, trackingUrl: json.trackingUrl }),
          );
        } catch {
          // ignore storage errors
        }
        router.push(json.trackingUrl);
      }
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!bagOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Sacola de pedidos"
      onClick={() => setBagOpen(false)}
    >
      <div
        className="animate-drawer flex h-full w-full max-w-md flex-col bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-warm)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {step === "BAG" ? "Sua Sacola" : "Finalizar Pedido"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {items.length} {items.length === 1 ? "item" : "itens"} · {mode === "DELIVERY" ? "Entrega" : "Retirada no balcão"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBagOpen(false)}
            aria-label="Fechar sacola"
            className="btn-secondary h-8 w-8 p-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-base font-bold">Sua sacola está vazia</p>
              <p className="max-w-xs text-xs text-[var(--text-secondary)]">
                Escolha pães quentinhos, cafés especiais ou pratos do bistrô para começar.
              </p>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="btn-primary mt-2 px-5 py-2 text-xs"
              >
                Explorar Cardápio
              </button>
            </div>
          ) : step === "BAG" ? (
            <div className="space-y-4">
              {/* Mode switcher */}
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("DELIVERY")}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                    mode === "DELIVERY"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Truck className="h-3.5 w-3.5" />
                  Entrega
                </button>
                <button
                  type="button"
                  onClick={() => setMode("RETIRADA")}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                    mode === "RETIRADA"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Store className="h-3.5 w-3.5" />
                  Retirada
                </button>
              </div>

              {/* Free delivery progress */}
              {mode === "DELIVERY" && storeSettings.freeDeliveryAbove > 0 && (
                <div className="rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-3">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {remainingFree <= 0
                      ? "Parabéns! Você ganhou frete grátis."
                      : `Faltam ${formatBRL(remainingFree)} para frete grátis`}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-success)] transition-all duration-300"
                      style={{ width: `${freeAbovePct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Cart lines */}
              <div className="divide-y divide-[var(--border-warm)] rounded-lg border border-[var(--border-warm)]">
                {items.map((it) => (
                  <div key={it.lineKey} className="flex gap-3 p-3">
                    <ProductPhoto
                      src={it.imageUrl}
                      alt={it.productName}
                      sector={it.sector}
                      className="h-14 w-16"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-bold">{it.productName}</p>
                        <button
                          type="button"
                          onClick={() => removeItem(it.lineKey)}
                          aria-label={`Remover ${it.productName}`}
                          className="text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {it.selectedModifiers.length > 0 && (
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {it.selectedModifiers.map((m) => m.optionName).join(", ")}
                        </p>
                      )}
                      {it.notes && (
                        <p className="mt-0.5 text-[11px] italic text-[var(--text-muted)]">
                          Obs: {it.notes}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-mono-num text-xs font-bold text-[var(--accent-primary)]">
                          {formatBRL((it.unitPrice + it.modifiersTotal) * it.qty)}
                        </span>
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] px-1 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateQty(it.lineKey, it.qty - 1)}
                            className="p-1"
                            aria-label="Diminuir"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="font-mono-num min-w-[1.5rem] text-center text-xs font-bold">
                            {it.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(it.lineKey, it.qty + 1)}
                            className="p-1"
                            aria-label="Aumentar"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupon box */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Cupom de Desconto
                </p>
                <div className="flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Ex.: FORNO10"
                    className="input-field font-mono-num uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => applyCoupon(couponInput)}
                    className="btn-secondary shrink-0 px-4 text-xs"
                  >
                    Aplicar
                  </button>
                </div>
                {couponErr && <p className="text-xs text-[var(--accent-danger)]">{couponErr}</p>}
                {couponEval?.valid && (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-success)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Cupom {couponEval.code} aplicado ({couponEval.label})
                  </p>
                )}
                {coupons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {coupons.slice(0, 3).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => applyCoupon(c.code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--brand-gold)] bg-[var(--brand-gold-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        <Tag className="h-3 w-3 text-[var(--brand-gold)]" />
                        {c.code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Cross-sell */}
              {crossSellProducts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Peça também
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {crossSellProducts.map((p) => (
                      <div
                        key={p.id}
                        className="flex w-44 shrink-0 flex-col gap-2 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-2.5"
                      >
                        <ProductPhoto src={p.imageUrl} alt={p.name} className="h-20 w-full" />
                        <p className="line-clamp-1 text-xs font-bold">{p.name}</p>
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num text-xs font-bold text-[var(--accent-primary)]">
                            {formatBRL(p.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItem({ product: p, qty: 1 })}
                            className="btn-primary h-7 w-7 p-0"
                            aria-label={`Adicionar ${p.name}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              <button
                type="button"
                onClick={() => setStep("BAG")}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                ← Voltar para revisão da sacola
              </button>

              {error && (
                <div className="rounded-xl border border-[var(--accent-danger)]/40 bg-[var(--accent-danger-soft)] p-3 text-xs font-semibold text-[var(--accent-danger)]">
                  {error}
                </div>
              )}

              <div className="grid gap-3">
                <label className="field-label">
                  Seu Nome *
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nome completo"
                    className="input-field normal-case tracking-normal font-normal"
                  />
                </label>
                <label className="field-label">
                  WhatsApp / Telefone *
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(formatPhoneBR(e.target.value))}
                    placeholder="(11) 99999-9999"
                    className="input-field normal-case tracking-normal font-normal font-mono-num"
                  />
                </label>
              </div>

              {mode === "DELIVERY" && (
                <div className="space-y-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    Endereço de Entrega
                  </p>

                  {loggedCustomer?.addresses && loggedCustomer.addresses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {loggedCustomer.addresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setZipCode(addr.zipCode ?? "");
                            setAddress(addr.street);
                            setNumber(addr.number);
                            setComplement(addr.complement ?? "");
                            setReference(addr.reference ?? "");
                            if (addr.zoneId) setSelectedZoneId(addr.zoneId);
                          }}
                          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold hover:border-[var(--accent-primary)]"
                        >
                          {addr.label}: {addr.street}, {addr.number}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      value={zipCode}
                      onChange={(e) => setZipCode(formatCep(e.target.value))}
                      placeholder="CEP (opcional)"
                      className="input-field font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={lookupCep}
                      disabled={cepLoading}
                      className="btn-secondary shrink-0 px-3 text-xs"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {cepLoading ? "..." : "Buscar"}
                    </button>
                  </div>

                  <label className="field-label">
                    Bairro / Região *
                    <select
                      value={activeZoneId ?? ""}
                      onChange={(e) => setSelectedZoneId(Number(e.target.value))}
                      className="input-field normal-case tracking-normal font-normal"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name} — {formatBRL(z.fee)} · ~{z.etaMinutes} min
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="field-label col-span-2">
                      Rua / Avenida *
                      <input
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Rua das Flores"
                        className="input-field normal-case tracking-normal font-normal"
                      />
                    </label>
                    <label className="field-label">
                      Nº *
                      <input
                        required
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        placeholder="240"
                        className="input-field normal-case tracking-normal font-normal"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="field-label">
                      Complemento
                      <input
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        placeholder="Apto, bloco..."
                        className="input-field normal-case tracking-normal font-normal"
                      />
                    </label>
                    <label className="field-label">
                      Referência
                      <input
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="Próximo a..."
                        className="input-field normal-case tracking-normal font-normal"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Schedule */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Quando receber?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleMode("NOW")}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      scheduleMode === "NOW"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "border-[var(--border-warm)] text-[var(--text-secondary)]"
                    }`}
                  >
                    Agora (~{zone?.etaMinutes ?? storeSettings.defaultPrepMinutes} min)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleMode("SCHEDULED")}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      scheduleMode === "SCHEDULED"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "border-[var(--border-warm)] text-[var(--text-secondary)]"
                    }`}
                  >
                    Agendar horário
                  </button>
                </div>
                {scheduleMode === "SCHEDULED" && (
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="input-field font-mono-num"
                  />
                )}
              </div>

              {/* Loyalty */}
              {canRedeem && (
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--brand-gold)]/40 bg-[var(--brand-gold-soft)] p-3">
                  <div className="flex items-center gap-2 text-xs">
                    <Award className="h-4 w-4 text-[var(--brand-gold)]" />
                    <span>
                      Usar <strong>{storeSettings.loyaltyRedeemPoints} pts</strong> ({formatBRL(storeSettings.loyaltyRedeemValue)} OFF)
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={redeemPoints}
                    onChange={(e) => setRedeemPoints(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                </label>
              )}

              {/* Payment method (2-section commercial selector) */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Forma de Pagamento
                </p>

                {/* Section 1: Pagar Online Agora */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Pagar Online Agora
                  </p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentTiming("ONLINE");
                        setPaymentMethod("PIX");
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                        paymentTiming === "ONLINE" && paymentMethod === "PIX"
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                          : "border-[var(--border-warm)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <QrCode className="h-4 w-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold">PIX Instantâneo</p>
                        <p className="text-[11px] font-normal text-[var(--text-secondary)]">
                          {paymentGateway?.provider === "MERCADO_PAGO"
                            ? "Aprovação automática (Mercado Pago)"
                            : "QR Code & Copia e Cola · Sem taxas"}
                        </p>
                      </div>
                    </button>

                    {paymentGateway?.onlineCardEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentTiming("ONLINE");
                          setPaymentMethod("CREDITO");
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                          paymentTiming === "ONLINE" && paymentMethod === "CREDITO"
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                            : "border-[var(--border-warm)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <CreditCard className="h-4 w-4 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold">Cartão Online (Crédito / Débito)</p>
                          <p className="text-[11px] font-normal text-[var(--text-secondary)]">
                            Checkout seguro Mercado Pago
                          </p>
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                {/* Section 2: Pagar na Entrega / Retirada */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                    {mode === "RETIRADA" ? "Pagar na Retirada" : "Pagar na Entrega"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "CREDITO", label: "Crédito (Maquininha)", icon: CreditCard },
                      { id: "DEBITO", label: "Débito (Maquininha)", icon: CreditCard },
                      { id: "VALE_REFEICAO", label: "Vale Refeição", icon: Wallet },
                      { id: "DINHEIRO", label: "Dinheiro", icon: Wallet },
                    ].map((pm) => {
                      const active =
                        paymentTiming === "ON_DELIVERY" && paymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => {
                            setPaymentTiming("ON_DELIVERY");
                            setPaymentMethod(pm.id as typeof paymentMethod);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                              : "border-[var(--border-warm)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <pm.icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="leading-tight">{pm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {paymentTiming === "ON_DELIVERY" && paymentMethod === "DINHEIRO" && (
                  <div className="space-y-1.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3">
                    <label className="field-label">
                      Troco para quanto? (R$) — opcional
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={changeFor}
                        onChange={(e) => setChangeFor(e.target.value)}
                        placeholder={`Ex.: ${Math.ceil(totals.total / 10) * 10}`}
                        className="input-field font-mono-num normal-case tracking-normal font-normal"
                      />
                    </label>
                    {changeFor.trim() && Number(changeFor) > 0 && (
                      Number(changeFor) >= totals.total ? (
                        <p className="font-mono-num text-xs font-semibold text-[var(--accent-success)]">
                          Troco a levar: {formatBRL(Number(changeFor) - totals.total)}
                        </p>
                      ) : (
                        <p className="text-xs font-semibold text-[var(--accent-danger)]">
                          O valor para troco deve ser maior ou igual a {formatBRL(totals.total)}.
                        </p>
                      )
                    )}
                  </div>
                )}
              </div>

              <label className="field-label">
                Observações Gerais
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Ex.: interfone não funciona, enviar guardanapos..."
                  className="input-field normal-case tracking-normal font-normal"
                />
              </label>
            </form>
          )}
        </div>

        {/* Summary footer */}
        {items.length > 0 && (
          <div className="border-t border-[var(--border-warm)] bg-[var(--bg-surface)] p-4">
            <div className="mb-3 space-y-1 text-xs">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Subtotal</span>
                <span className="font-mono-num">{formatBRL(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-[var(--accent-success)] font-semibold">
                  <span>Descontos</span>
                  <span className="font-mono-num">-{formatBRL(totals.discount)}</span>
                </div>
              )}
              {mode === "DELIVERY" && (
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Taxa de entrega</span>
                  <span className="font-mono-num">
                    {totals.deliveryFee === 0 ? "Grátis" : formatBRL(totals.deliveryFee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--border-warm)] pt-1.5 text-sm font-bold">
                <span>Total</span>
                <span className="font-mono-num text-[var(--accent-primary)]">
                  {formatBRL(totals.total)}
                </span>
              </div>
            </div>

            {missingMin > 0 && (
              <p className="mb-2 text-center text-xs font-semibold text-[var(--accent-warning)]">
                Pedido mínimo em {zone?.name}: faltam {formatBRL(missingMin)}
              </p>
            )}

            {step === "BAG" ? (
              <button
                key="btn-to-checkout"
                type="button"
                disabled={missingMin > 0 || !storeSettings.isDeliveryOpen}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setStep("CHECKOUT");
                }}
                className="btn-primary h-11 w-full text-sm"
              >
                {!storeSettings.isDeliveryOpen
                  ? "Loja pausada no momento"
                  : "Continuar para Entrega & Pagamento"}
              </button>
            ) : (
              <button
                key="btn-confirm-order"
                type="submit"
                form="checkout-form"
                disabled={submitting || missingMin > 0}
                className="btn-primary h-11 w-full text-sm"
              >
                {submitting ? "Enviando pedido..." : `Confirmar Pedido · ${formatBRL(totals.total)}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
