"use client";

import { useMemo, useState } from "react";
import {
  CakeSlice,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  QrCode,
  Store,
  Truck,
} from "lucide-react";
import { StorefrontShell } from "./StorefrontShell";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { buildWhatsAppLink, formatBRL, formatPhoneBR, roundMoney } from "@/lib/domain";
import type { PixQrPayloadDto, StoreSettingsDto } from "@/lib/types";

export interface SelectableDateOption {
  iso: string;
  weekday: string;
  dayMonth: string;
}

interface CakeModelOption {
  id: string;
  name: string;
  subtitle: string;
  pricePerKg: number;
  imageUrl: string | null;
  defaultFlavorId: string;
  defaultFillingId: string;
}

interface PerKgOption {
  id: string;
  label: string;
  extraPerKg: number;
}

interface FlatOption {
  id: string;
  label: string;
  price: number;
}

const CAKE_MODELS: CakeModelOption[] = [
  {
    id: "red-velvet",
    name: "Bolo Red Velvet Clássico",
    subtitle: "Massa aveludada de cacau e frutas vermelhas",
    pricePerKg: 135,
    imageUrl: "/images/products/red-velvet.jpg",
    defaultFlavorId: "red-velvet-cacau",
    defaultFillingId: "cream-cheese-frutas",
  },
  {
    id: "choco-belga",
    name: "Bolo Chocolate Belga 70%",
    subtitle: "Úmido e intenso com ganache brilhante",
    pricePerKg: 145,
    imageUrl: null,
    defaultFlavorId: "cacau-70",
    defaultFillingId: "brigadeiro-belga",
  },
  {
    id: "ninho-morango",
    name: "Bolo Ninho com Morango",
    subtitle: "Leve e cremoso com morangos frescos",
    pricePerKg: 130,
    imageUrl: null,
    defaultFlavorId: "baunilha",
    defaultFillingId: "ninho-morango",
  },
  {
    id: "torta-limao",
    name: "Torta Limão Siciliano",
    subtitle: "Base sablée crocante e curd cítrico",
    pricePerKg: 125,
    imageUrl: "/images/products/tartelete-limao.jpg",
    defaultFlavorId: "sablee",
    defaultFillingId: "curd-limao",
  },
];

const WEIGHT_OPTIONS: Array<{ kg: number; label: string; servings: string; popular?: boolean }> = [
  { kg: 1, label: "1 kg", servings: "~10 fatias" },
  { kg: 1.5, label: "1,5 kg", servings: "~15 fatias" },
  { kg: 2, label: "2 kg", servings: "~20 fatias", popular: true },
  { kg: 3, label: "3 kg", servings: "~30 fatias" },
  { kg: 4, label: "4 kg", servings: "~40 fatias" },
  { kg: 5, label: "5 kg", servings: "~50 fatias" },
];

const FLAVOR_OPTIONS: PerKgOption[] = [
  { id: "red-velvet-cacau", label: "Red Velvet de Cacau", extraPerKg: 0 },
  { id: "cacau-70", label: "Cacau 70% Belga", extraPerKg: 0 },
  { id: "baunilha", label: "Pão de Ló de Baunilha", extraPerKg: 0 },
  { id: "sablee", label: "Massa Sablée Crocante", extraPerKg: 0 },
  { id: "nozes-canela", label: "Nozes & Canela", extraPerKg: 15 },
  { id: "pistache", label: "Pistache Artesanal", extraPerKg: 25 },
];

const FILLING_OPTIONS: PerKgOption[] = [
  { id: "cream-cheese-frutas", label: "Cream Cheese & Frutas Vermelhas", extraPerKg: 0 },
  { id: "brigadeiro-belga", label: "Brigadeiro Belga Meio Amargo", extraPerKg: 0 },
  { id: "ninho-morango", label: "Leite Ninho & Morangos", extraPerKg: 0 },
  { id: "curd-limao", label: "Curd de Limão Siciliano", extraPerKg: 0 },
  { id: "doce-leite-nozes", label: "Doce de Leite & Nozes", extraPerKg: 10 },
  { id: "ganache-pistache", label: "Ganache de Pistache", extraPerKg: 20 },
];

const DECORATION_OPTIONS: FlatOption[] = [
  { id: "classico", label: "Clássico Espatulado", price: 0 },
  { id: "naked-frutas", label: "Naked Cake com Frutas", price: 25 },
  { id: "flores-dourado", label: "Flores Naturais & Dourado", price: 45 },
  { id: "tematico", label: "Temático / Festivo", price: 55 },
];

const EXTRA_OPTIONS: FlatOption[] = [
  { id: "topo-parabens", label: 'Topo "Parabéns"', price: 18 },
  { id: "velas", label: "Velas Especiais", price: 12 },
  { id: "cartao", label: "Cartão Dedicatória", price: 0 },
  { id: "caixa-presente", label: "Caixa Presente", price: 20 },
];

const TIME_SLOTS = ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00"];
const DELIVERY_FEE = 15;

interface ConfirmationSnapshot {
  code: string;
  title: string;
  flavor: string;
  filling: string;
  weightLabel: string;
  servings: string;
  decoration: string;
  extrasText: string;
  modalityLabel: string;
  dateLabel: string;
  slot: string;
  totalPrice: number;
  depositPrice: number;
  customerName: string;
  customerPhone: string;
  depositPix: PixQrPayloadDto | null;
}

export function CakeOrdersClient({
  storeSettings,
  availableDates,
  loggedCustomer,
}: {
  storeSettings: StoreSettingsDto;
  availableDates: SelectableDateOption[];
  loggedCustomer: { name: string; phone: string } | null;
}) {
  const [modelId, setModelId] = useState(CAKE_MODELS[0].id);
  const [weightKg, setWeightKg] = useState<number>(2);
  const [flavorId, setFlavorId] = useState(CAKE_MODELS[0].defaultFlavorId);
  const [fillingId, setFillingId] = useState(CAKE_MODELS[0].defaultFillingId);
  const [decorationId, setDecorationId] = useState(DECORATION_OPTIONS[0].id);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [modality, setModality] = useState<"RETIRADA" | "ENTREGA">("RETIRADA");
  const [deliveryDate, setDeliveryDate] = useState(availableDates[0]?.iso ?? "");
  const [deliverySlot, setDeliverySlot] = useState("15:00");

  const [name, setName] = useState(loggedCustomer?.name ?? "");
  const [phone, setPhone] = useState(loggedCustomer?.phone ? formatPhoneBR(loggedCustomer.phone) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmationSnapshot | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  const selectedModel = useMemo(
    () => CAKE_MODELS.find((m) => m.id === modelId) ?? CAKE_MODELS[0],
    [modelId],
  );
  const selectedWeight = useMemo(
    () => WEIGHT_OPTIONS.find((w) => w.kg === weightKg) ?? WEIGHT_OPTIONS[2],
    [weightKg],
  );
  const selectedFlavor = useMemo(
    () => FLAVOR_OPTIONS.find((f) => f.id === flavorId) ?? FLAVOR_OPTIONS[0],
    [flavorId],
  );
  const selectedFilling = useMemo(
    () => FILLING_OPTIONS.find((f) => f.id === fillingId) ?? FILLING_OPTIONS[0],
    [fillingId],
  );
  const selectedDecoration = useMemo(
    () => DECORATION_OPTIONS.find((d) => d.id === decorationId) ?? DECORATION_OPTIONS[0],
    [decorationId],
  );
  const selectedExtras = useMemo(
    () => EXTRA_OPTIONS.filter((ex) => selectedExtraIds.includes(ex.id)),
    [selectedExtraIds],
  );
  const selectedDateObj = useMemo(
    () => availableDates.find((d) => d.iso === deliveryDate) ?? availableDates[0] ?? null,
    [availableDates, deliveryDate],
  );

  const unitPricePerKg = roundMoney(
    selectedModel.pricePerKg + selectedFlavor.extraPerKg + selectedFilling.extraPerKg,
  );
  const baseCakePrice = roundMoney(unitPricePerKg * selectedWeight.kg);
  const extrasTotal = roundMoney(selectedExtras.reduce((sum, e) => sum + e.price, 0));
  const deliveryCost = modality === "ENTREGA" ? DELIVERY_FEE : 0;
  const totalPrice = roundMoney(baseCakePrice + selectedDecoration.price + extrasTotal + deliveryCost);
  const depositPrice = roundMoney(totalPrice * 0.5);

  function selectModel(model: CakeModelOption) {
    setModelId(model.id);
    setFlavorId(model.defaultFlavorId);
    setFillingId(model.defaultFillingId);
  }

  function toggleExtra(id: string) {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName.length < 2) {
      setError("Informe seu nome para registrarmos a encomenda.");
      return;
    }
    if (trimmedPhone.replace(/\D/g, "").length < 10) {
      setError("Informe um WhatsApp válido com DDD.");
      return;
    }
    if (!deliveryDate) {
      setError("Selecione uma data disponível.");
      return;
    }

    setBusy(true);
    try {
      const title = `${selectedModel.name} (${selectedWeight.label})`;
      const extrasText =
        selectedExtras.length > 0 ? selectedExtras.map((ex) => ex.label).join(", ") : "Nenhum";
      const modalityLabel = modality === "ENTREGA" ? "Entrega Agendada" : "Retirada na Loja";
      const themeNotes = `Acabamento: ${selectedDecoration.label} | Adicionais: ${extrasText} | Modalidade: ${modalityLabel}`;

      const res = await fetch("/api/cakes/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: trimmedName,
          customerPhone: trimmedPhone,
          title,
          weightKg: selectedWeight.kg,
          flavor: selectedFlavor.label,
          filling: selectedFilling.label,
          deliveryDate,
          deliverySlot,
          themeNotes,
          totalPrice,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível registrar a encomenda.");
        return;
      }

      setConfirmed({
        code: json.cakeOrder.code,
        title,
        flavor: selectedFlavor.label,
        filling: selectedFilling.label,
        weightLabel: selectedWeight.label,
        servings: selectedWeight.servings,
        decoration: selectedDecoration.label,
        extrasText,
        modalityLabel,
        dateLabel: selectedDateObj
          ? `${selectedDateObj.weekday}, ${selectedDateObj.dayMonth}`
          : deliveryDate,
        slot: deliverySlot,
        totalPrice,
        depositPrice: json.depositAmount ?? depositPrice,
        customerName: trimmedName,
        customerPhone: trimmedPhone,
        depositPix: (json.depositPix as PixQrPayloadDto | null) ?? null,
      });
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  function copyDepositPix() {
    if (!confirmed?.depositPix?.pixPayload) return;
    void navigator.clipboard?.writeText(confirmed.depositPix.pixPayload);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2600);
  }

  const waUrl = confirmed
    ? buildWhatsAppLink(
        storeSettings.whatsapp || storeSettings.phone,
        [
          `Olá ${storeSettings.storeName}! Acabei de solicitar a encomenda *${confirmed.code}*:`,
          `• Modelo: ${confirmed.title} (${confirmed.servings})`,
          `• Massa: ${confirmed.flavor}`,
          `• Recheio: ${confirmed.filling}`,
          `• Acabamento: ${confirmed.decoration}`,
          `• Adicionais: ${confirmed.extrasText}`,
          `• Modalidade: ${confirmed.modalityLabel}`,
          `• Data/Hora: ${confirmed.dateLabel} às ${confirmed.slot}`,
          `• Total estimado: ${formatBRL(confirmed.totalPrice)} (sinal 50%: ${formatBRL(confirmed.depositPrice)})`,
          `• Cliente: ${confirmed.customerName} (${confirmed.customerPhone})`,
          confirmed.depositPix ? "Estou enviando o comprovante do PIX de sinal." : null,
        ]
          .filter(Boolean)
          .join("\n"),
      )
    : null;

  return (
    <StorefrontShell storeSettings={storeSettings} isOpen={storeSettings.isDeliveryOpen}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Monte sua Encomenda
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Escolha modelo, tamanho, sabor, acabamento e data em poucos cliques — o valor é calculado automaticamente.
          </p>
        </div>

        {confirmed ? (
          <div className="surface-card mx-auto max-w-xl space-y-5 p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-success-soft)] text-[var(--accent-success)]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="font-mono-num text-xs font-semibold text-[var(--accent-primary)]">
                Protocolo {confirmed.code}
              </p>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                Encomenda Registrada!
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Pague o sinal de 50% via PIX abaixo e envie o comprovante no WhatsApp para confirmarmos a produção.
              </p>
            </div>

            {confirmed.depositPix && (
              <div className="space-y-3 rounded-xl border border-[var(--accent-primary)]/25 bg-[var(--accent-primary-soft)]/35 p-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-[var(--accent-primary)]" />
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      QR Code PIX do Sinal (50%)
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
                    {formatBRL(confirmed.depositPrice)}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-3 sm:flex-row">
                  {confirmed.depositPix.qrDataUrl && (
                    <div className="shrink-0 rounded-lg border border-[var(--border-warm)] bg-white p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={confirmed.depositPix.qrDataUrl}
                        alt={`QR Code PIX sinal ${confirmed.code}`}
                        className="h-36 w-36"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Recebedor: <strong className="text-[var(--text-primary)]">{confirmed.depositPix.merchantName}</strong>
                    </p>
                    <div className="font-mono break-all rounded-lg border border-[var(--border-warm)] bg-[var(--bg-surface)] p-2 text-[10px] text-[var(--text-secondary)]">
                      {confirmed.depositPix.pixPayload}
                    </div>
                    <button
                      type="button"
                      onClick={copyDepositPix}
                      className="btn-primary h-9 w-full px-3 text-xs"
                    >
                      {copiedPix ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedPix ? "PIX do sinal copiado!" : "Copiar PIX do sinal"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-4 text-left text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Modelo</span>
                <span className="font-semibold text-[var(--text-primary)]">{confirmed.title}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Massa / Sabor</span>
                <span className="font-medium text-[var(--text-primary)]">{confirmed.flavor}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Recheio</span>
                <span className="font-medium text-[var(--text-primary)]">{confirmed.filling}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Acabamento</span>
                <span className="font-medium text-[var(--text-primary)]">{confirmed.decoration}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Adicionais</span>
                <span className="font-medium text-[var(--text-primary)]">{confirmed.extrasText}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">{confirmed.modalityLabel}</span>
                <span className="font-mono-num font-medium text-[var(--text-primary)]">
                  {confirmed.dateLabel} · {confirmed.slot}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-warm)] pt-2 text-sm">
                <span className="font-semibold">Total estimado</span>
                <span className="font-mono-num font-bold text-[var(--text-primary)]">
                  {formatBRL(confirmed.totalPrice)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[var(--accent-primary)]">
                <span className="font-semibold">Sinal para reserva (50%)</span>
                <span className="font-mono-num font-bold">{formatBRL(confirmed.depositPrice)}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary h-10 flex-1 px-4 text-xs"
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar comprovante no WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={() => setConfirmed(null)}
                className="btn-secondary h-10 px-4 text-xs"
              >
                Fazer nova encomenda
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left 7 columns: 100% click-to-select configurator */}
            <div className="space-y-5 lg:col-span-7">
              {/* 1. Modelo */}
              <section className="surface-card space-y-3 p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">1. Escolha o modelo</h2>
                  <span className="badge bg-[var(--bg-elevated)] text-[var(--text-secondary)]">Obrigatório</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {CAKE_MODELS.map((m) => {
                    const active = m.id === modelId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => selectModel(m)}
                        aria-pressed={active}
                        className={`flex items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <ProductPhoto
                          src={m.imageUrl}
                          alt={m.name}
                          sector="CONFEITARIA"
                          className="h-16 w-16 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-[13px] font-semibold leading-snug text-[var(--text-primary)]">
                              {m.name}
                            </p>
                            {active && (
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white">
                                <Check className="h-2.5 w-2.5" strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                            {m.subtitle}
                          </p>
                          <p className="font-mono-num mt-1 text-xs font-bold text-[var(--accent-primary)]">
                            {formatBRL(m.pricePerKg)}/kg
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Peso / Tamanho */}
              <section className="surface-card space-y-3 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">2. Peso e rendimento</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {WEIGHT_OPTIONS.map((w) => {
                    const active = w.kg === weightKg;
                    return (
                      <button
                        key={w.kg}
                        type="button"
                        onClick={() => setWeightKg(w.kg)}
                        aria-pressed={active}
                        className={`relative flex flex-col items-center rounded-lg border px-2 py-2.5 text-center transition-colors ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <span className="font-mono-num text-sm font-bold">{w.label}</span>
                        <span className={`text-[10px] ${active ? "text-white/90" : "text-[var(--text-muted)]"}`}>
                          {w.servings}
                        </span>
                        {w.popular && !active && (
                          <span className="mt-1 text-[9px] font-semibold text-[var(--accent-primary)]">
                            Popular
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Massa / Sabor */}
              <section className="surface-card space-y-3 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">3. Massa / Sabor</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {FLAVOR_OPTIONS.map((f) => {
                    const active = f.id === flavorId;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFlavorId(f.id)}
                        aria-pressed={active}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] font-semibold text-[var(--text-primary)]"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              active
                                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                                : "border-[var(--border-strong)]"
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                          </span>
                          {f.label}
                        </span>
                        <span className="font-mono-num shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                          {f.extraPerKg > 0 ? `+${formatBRL(f.extraPerKg)}/kg` : "Incluso"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 4. Recheio */}
              <section className="surface-card space-y-3 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">4. Recheio</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {FILLING_OPTIONS.map((f) => {
                    const active = f.id === fillingId;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFillingId(f.id)}
                        aria-pressed={active}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] font-semibold text-[var(--text-primary)]"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              active
                                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                                : "border-[var(--border-strong)]"
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                          </span>
                          {f.label}
                        </span>
                        <span className="font-mono-num shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                          {f.extraPerKg > 0 ? `+${formatBRL(f.extraPerKg)}/kg` : "Incluso"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 5. Acabamento & Extras */}
              <section className="surface-card space-y-4 p-4 sm:p-5">
                <div className="space-y-2.5">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">5. Acabamento</h2>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {DECORATION_OPTIONS.map((d) => {
                      const active = d.id === decorationId;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDecorationId(d.id)}
                          aria-pressed={active}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] font-semibold text-[var(--text-primary)]"
                              : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <span>{d.label}</span>
                          <span className="font-mono-num shrink-0 text-[11px] text-[var(--text-muted)]">
                            {d.price > 0 ? `+${formatBRL(d.price)}` : "Incluso"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-[var(--border-warm)] pt-4">
                  <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                    Adicionais opcionais (selecione quantos quiser)
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {EXTRA_OPTIONS.map((ex) => {
                      const checked = selectedExtraIds.includes(ex.id);
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => toggleExtra(ex.id)}
                          aria-pressed={checked}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            checked
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] font-semibold text-[var(--text-primary)]"
                              : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                                  : "border-[var(--border-strong)]"
                              }`}
                            >
                              {checked && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                            </span>
                            {ex.label}
                          </span>
                          <span className="font-mono-num shrink-0 text-[11px] text-[var(--text-muted)]">
                            {ex.price > 0 ? `+${formatBRL(ex.price)}` : "Grátis"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 6. Modalidade, Data & Horário */}
              <section className="surface-card space-y-4 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">6. Retirada ou entrega</h2>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setModality("RETIRADA")}
                    aria-pressed={modality === "RETIRADA"}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      modality === "RETIRADA"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Store className="h-4 w-4" />
                    Retirada (Grátis)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModality("ENTREGA")}
                    aria-pressed={modality === "ENTREGA"}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      modality === "ENTREGA"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Truck className="h-4 w-4" />
                    Entrega (+{formatBRL(DELIVERY_FEE)})
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">Selecione a data</p>
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {availableDates.map((d) => {
                      const active = d.iso === deliveryDate;
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => setDeliveryDate(d.iso)}
                          aria-pressed={active}
                          className={`flex shrink-0 flex-col items-center rounded-lg border px-3 py-2 text-xs transition-colors ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] font-semibold text-white"
                              : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <span className={`text-[10px] ${active ? "text-white/90" : "text-[var(--text-muted)]"}`}>
                            {d.weekday}
                          </span>
                          <span className="font-mono-num font-bold">{d.dayMonth}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <Clock className="h-3.5 w-3.5" />
                    Selecione o horário
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {TIME_SLOTS.map((slot) => {
                      const active = slot === deliverySlot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setDeliverySlot(slot)}
                          aria-pressed={active}
                          className={`font-mono-num rounded-lg border py-2 text-xs font-semibold transition-colors ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                              : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>

            {/* Right 5 columns: Sticky Live Summary & Contact */}
            <aside className="lg:sticky lg:top-20 lg:col-span-5">
              <div className="surface-card space-y-4 p-5">
                <div className="flex items-center gap-2 border-b border-[var(--border-warm)] pb-3">
                  <CakeSlice className="h-5 w-5 text-[var(--accent-primary)]" />
                  <h2 className="text-base font-bold text-[var(--text-primary)]">Resumo automático</h2>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Modelo</span>
                    <span className="text-right font-semibold text-[var(--text-primary)]">
                      {selectedModel.name}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Tamanho</span>
                    <span className="font-mono-num font-medium text-[var(--text-primary)]">
                      {selectedWeight.label} ({selectedWeight.servings})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Massa</span>
                    <span className="text-right font-medium text-[var(--text-primary)]">
                      {selectedFlavor.label}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Recheio</span>
                    <span className="text-right font-medium text-[var(--text-primary)]">
                      {selectedFilling.label}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Acabamento</span>
                    <span className="text-right font-medium text-[var(--text-primary)]">
                      {selectedDecoration.label}
                    </span>
                  </div>
                  {selectedExtras.length > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Adicionais</span>
                      <span className="text-right font-medium text-[var(--text-primary)]">
                        {selectedExtras.map((ex) => ex.label).join(", ")}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">
                      {modality === "ENTREGA" ? "Entrega agendada" : "Retirada na loja"}
                    </span>
                    <span className="font-mono-num font-medium text-[var(--text-primary)]">
                      {selectedDateObj ? `${selectedDateObj.weekday}, ${selectedDateObj.dayMonth}` : deliveryDate} · {deliverySlot}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg bg-[var(--bg-elevated)] p-3.5 text-xs">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Bolo ({selectedWeight.label} × {formatBRL(unitPricePerKg)}/kg)</span>
                    <span className="font-mono-num">{formatBRL(baseCakePrice)}</span>
                  </div>
                  {selectedDecoration.price > 0 && (
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>Acabamento</span>
                      <span className="font-mono-num">{formatBRL(selectedDecoration.price)}</span>
                    </div>
                  )}
                  {extrasTotal > 0 && (
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>Adicionais</span>
                      <span className="font-mono-num">{formatBRL(extrasTotal)}</span>
                    </div>
                  )}
                  {deliveryCost > 0 && (
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>Taxa de entrega</span>
                      <span className="font-mono-num">{formatBRL(deliveryCost)}</span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between border-t border-[var(--border-warm)] pt-2">
                    <span className="text-sm font-bold text-[var(--text-primary)]">Total</span>
                    <span className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                      {formatBRL(totalPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] font-semibold text-[var(--accent-primary)]">
                    <span>Sinal para confirmação (50%)</span>
                    <span className="font-mono-num">{formatBRL(depositPrice)}</span>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[var(--border-warm)] pt-4">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">Seus dados para contato</p>
                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[var(--accent-danger)]/30 bg-[var(--accent-danger-soft)] px-3 py-2 text-xs font-medium text-[var(--accent-danger)]"
                    >
                      {error}
                    </div>
                  )}
                  <label className="field-label">
                    Seu Nome
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nome completo"
                      className="input-field font-normal"
                    />
                  </label>
                  <label className="field-label">
                    WhatsApp
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="input-field font-mono-num font-normal"
                    />
                  </label>
                  <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
                    {busy ? "Registrando..." : `Confirmar Encomenda · ${formatBRL(totalPrice)}`}
                  </button>
                </div>
              </div>
            </aside>
          </form>
        )}
      </div>
    </StorefrontShell>
  );
}
