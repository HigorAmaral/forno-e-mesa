"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CakeSlice,
  Calendar,
  CheckCircle2,
  Phone,
  Sparkles,
  Users,
} from "lucide-react";
import { CustomerNavShell } from "./CustomerNavShell";
import { buildWhatsAppLink, formatBRL } from "@/lib/domain";

interface CakeOrderPortalClientProps {
  storeName: string;
  openingHours: string;
  phone: string;
  isDeliveryOpen: boolean;
  loggedCustomer: {
    name: string;
    phone: string;
  } | null;
}

const WEIGHT_OPTIONS = [
  { kg: 1.5, serves: "12–15 fatias" },
  { kg: 2, serves: "18–22 fatias" },
  { kg: 3, serves: "28–32 fatias" },
  { kg: 4, serves: "38–44 fatias" },
  { kg: 5, serves: "48–55 fatias" },
];

const FLAVORS = [
  "Baunilha de Madagascar",
  "Chocolate Belga 54%",
  "Red Velvet Artesanal",
  "Cenoura com Especiarias",
  "Limão Siciliano",
  "Nozes & Mel",
];

const FILLINGS = [
  { name: "Brigadeiro Gourmet Meio Amargo", premium: false },
  { name: "Ninho Cremoso com Morangos Frescos", premium: false },
  { name: "Doce de Leite Mineiro com Flor de Sal", premium: false },
  { name: "Ganache de Pistache Siciliano", premium: true },
  { name: "Compota de Frutas Vermelhas & Mascarpone", premium: true },
  { name: "Creme de Avelã com Crocante de Nozes", premium: true },
];

const SLOTS = ["10:00", "12:00", "14:00", "16:00", "18:00", "19:30"];

function minCakeDateISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

interface CakeConfirmation {
  code: string;
  title: string;
  weightKg: number;
  flavor: string;
  filling: string;
  deliveryDate: string;
  deliverySlot: string;
  totalPrice: number;
}

export function CakeOrderPortalClient({
  storeName,
  openingHours,
  phone,
  isDeliveryOpen,
  loggedCustomer,
}: CakeOrderPortalClientProps) {
  const [customerName, setCustomerName] = useState(loggedCustomer?.name ?? "");
  const [customerPhone, setCustomerPhone] = useState(loggedCustomer?.phone ?? "");
  const [title, setTitle] = useState("Bolo de Aniversário Artesanal");
  const [weightKg, setWeightKg] = useState(2);
  const [flavor, setFlavor] = useState(FLAVORS[0]);
  const [filling, setFilling] = useState(FILLINGS[1].name);
  const [minDate, setMinDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliverySlot, setDeliverySlot] = useState("16:00");

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const minD = minCakeDateISO();
      setMinDate(minD);
      setDeliveryDate((prev) => prev || minD);
    });
    return () => cancelAnimationFrame(rafId);
  }, []);
  const [themeNotes, setThemeNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<CakeConfirmation | null>(null);

  const estimatedTotal = useMemo(() => {
    const isPremium = FILLINGS.find((f) => f.name === filling)?.premium ?? false;
    return Math.round(weightKg * (isPremium ? 135 : 115));
  }, [weightKg, filling]);

  const currentServes =
    WEIGHT_OPTIONS.find((w) => w.kg === weightKg)?.serves ??
    `${Math.round(weightKg * 10)} fatias`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cakes/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          title: title.trim(),
          weightKg,
          flavor,
          filling,
          themeNotes: themeNotes.trim() || undefined,
          deliveryDate,
          deliverySlot,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao enviar solicitação de encomenda.");
        return;
      }
      setConfirmed(json.cake as CakeConfirmation);
    } catch {
      setError("Erro de conexão ao enviar sua encomenda.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CustomerNavShell
      storeName={storeName}
      openingHours={openingHours}
      isDeliveryOpen={isDeliveryOpen}
      subtitle="Confeitaria Sob Encomenda"
    >
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Hero */}
        <section className="fm-hero-oven animate-cafe-rise rounded-3xl p-6 text-[#F7F1E8] sm:p-8">
          <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#FDE6D8]">
                <Sparkles className="h-3.5 w-3.5 text-[#E0A94E]" />
                Ateliê de Confeitaria Artesanal
              </span>
              <h1 className="font-display text-2xl font-bold text-white sm:text-4xl">
                Encomende seu Bolo
              </h1>
              <p className="max-w-xl text-xs text-stone-300 sm:text-sm">
                Personalize massa, recheio, peso e decoração. Enviamos seu orçamento
                direto para nossa confeitaria com valor estimado na hora.
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/8 px-4 py-3 text-right backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone-300">
                Estimativa atual
              </p>
              <p className="font-mono-num text-2xl font-bold text-[#E0A94E]">
                {formatBRL(estimatedTotal)}
              </p>
              <p className="text-[11px] text-stone-300">
                {weightKg} kg · {currentServes}
              </p>
            </div>
          </div>
        </section>

        {confirmed ? (
          <section className="card-bistro animate-scale-in mx-auto max-w-xl space-y-5 p-6 text-center sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <span className="chip fm-badge-gold font-mono-num">
                Encomenda {confirmed.code}
              </span>
              <h2 className="font-display mt-2 text-2xl font-bold">
                Pedido recebido pela confeitaria!
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Nossa equipe confirmará os detalhes finais e o sinal pelo WhatsApp.
              </p>
            </div>

            <div className="grid gap-3 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-4 text-left text-xs sm:grid-cols-2">
              <div className="sm:col-span-2">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Bolo
                </p>
                <p className="mt-0.5 text-sm font-bold">{confirmed.title}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Massa &amp; Recheio
                </p>
                <p className="mt-0.5 font-semibold">
                  {confirmed.flavor} + {confirmed.filling}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Retirada / Entrega
                </p>
                <p className="font-mono-num mt-0.5 font-bold">
                  {confirmed.deliveryDate.split("-").reverse().join("/")} às{" "}
                  {confirmed.deliverySlot}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Peso
                </p>
                <p className="font-mono-num mt-0.5 font-bold">
                  {confirmed.weightKg} kg
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Valor Estimado
                </p>
                <p className="font-mono-num mt-0.5 text-sm font-bold text-[var(--accent-primary)]">
                  {formatBRL(confirmed.totalPrice)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              <a
                href={
                  buildWhatsAppLink(
                    phone,
                    `Olá ${storeName}! Enviei a encomenda ${confirmed.code}: ${confirmed.title} (${confirmed.weightKg}kg, ${confirmed.flavor} com ${confirmed.filling}) para ${confirmed.deliveryDate} às ${confirmed.deliverySlot}.`,
                  ) ?? undefined
                }
                target="_blank"
                rel="noreferrer"
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                <Phone className="h-3.5 w-3.5" />
                Falar com a Confeitaria no WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setConfirmed(null)}
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Nova encomenda
              </button>
              <Link
                href="/conta"
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Minha Conta
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Cake Builder Form */}
            <form
              onSubmit={handleSubmit}
              className="card-bistro space-y-5 p-5 sm:p-6 lg:col-span-8"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-warm)] pb-3">
                <h2 className="font-display flex items-center gap-2 text-lg font-bold">
                  <CakeSlice className="h-5 w-5 text-[var(--accent-primary)]" />
                  Monte seu Bolo Personalizado
                </h2>
                <span className="chip fm-badge-gold">Antecedência mín. 48h</span>
              </div>

              <label className="field-label">
                Ocasião / Título do Bolo *
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Bolo Aniversário Sofia — Tema Jardim"
                  className="input-field"
                />
              </label>

              {/* Weight Picker */}
              <div className="space-y-2">
                <span className="field-label">Peso &amp; Rendimento</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {WEIGHT_OPTIONS.map((opt) => {
                    const active = weightKg === opt.kg;
                    return (
                      <button
                        key={opt.kg}
                        type="button"
                        onClick={() => setWeightKg(opt.kg)}
                        className={`rounded-xl border p-2.5 text-center transition ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white shadow-xs"
                            : "border-[var(--border-warm)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]"
                        }`}
                      >
                        <p className="font-mono-num text-sm font-bold">{opt.kg} kg</p>
                        <p
                          className={`text-[10px] ${
                            active ? "text-white/85" : "text-[var(--text-secondary)]"
                          }`}
                        >
                          {opt.serves}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Flavor & Filling */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">
                  Massa Artesanal *
                  <select
                    value={flavor}
                    onChange={(e) => setFlavor(e.target.value)}
                    className="input-field"
                  >
                    {FLAVORS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field-label">
                  Recheio *
                  <select
                    value={filling}
                    onChange={(e) => setFilling(e.target.value)}
                    className="input-field"
                  >
                    {FILLINGS.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name} {f.premium ? "(Especial)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Date & Slot */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">
                  Data desejada *
                  <input
                    type="date"
                    required
                    min={minDate || undefined}
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="input-field font-mono-num"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="field-label">Horário previsto</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setDeliverySlot(slot)}
                        className={`font-mono-num min-h-9 rounded-lg border text-xs font-semibold transition ${
                          deliverySlot === slot
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Theme & Dedication */}
              <label className="field-label">
                Decoração, cores e frase no topo (opcional)
                <textarea
                  rows={2}
                  value={themeNotes}
                  onChange={(e) => setThemeNotes(e.target.value)}
                  placeholder="Ex: Cobertura de buttercream off-white, flores secas e topo escrito 'Parabéns, Lucas!'"
                  className="input-field resize-none"
                />
              </label>

              {/* Contact */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field-label">
                  Seu nome completo *
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ex: Fernanda Souza"
                    className="input-field"
                  />
                </label>
                <label className="field-label">
                  WhatsApp para confirmação *
                  <input
                    type="tel"
                    required
                    minLength={8}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="(11) 98888-0000"
                    className="input-field"
                  />
                </label>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-50"
              >
                <CakeSlice className="h-4 w-4" />
                {busy
                  ? "Enviando para a confeitaria..."
                  : `Solicitar Encomenda · ${formatBRL(estimatedTotal)}`}
              </button>
            </form>

            {/* Live Summary Sidebar */}
            <aside className="space-y-4 lg:col-span-4">
              <div className="card-bistro space-y-3 p-5">
                <h3 className="font-display text-base font-bold">
                  Resumo da sua Encomenda
                </h3>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2 border-b border-[var(--table-row-border)] pb-2">
                    <dt className="text-[var(--text-secondary)]">Peso</dt>
                    <dd className="font-mono-num font-bold">
                      {weightKg} kg ({currentServes})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[var(--table-row-border)] pb-2">
                    <dt className="text-[var(--text-secondary)]">Massa</dt>
                    <dd className="text-right font-semibold">{flavor}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[var(--table-row-border)] pb-2">
                    <dt className="text-[var(--text-secondary)]">Recheio</dt>
                    <dd className="text-right font-semibold">{filling}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[var(--table-row-border)] pb-2">
                    <dt className="text-[var(--text-secondary)]">Data</dt>
                    <dd className="font-mono-num font-bold">
                      {deliveryDate.split("-").reverse().join("/")} · {deliverySlot}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 pt-1">
                    <dt className="font-bold">Total Estimado</dt>
                    <dd className="font-mono-num text-base font-bold text-[var(--accent-primary)]">
                      {formatBRL(estimatedTotal)}
                    </dd>
                  </div>
                </dl>
                <p className="rounded-xl bg-[var(--bg-elevated)] p-3 text-[11px] text-[var(--text-secondary)]">
                  Sinal de 30% ({formatBRL(Math.round(estimatedTotal * 0.3))}) via PIX
                  após validação da decoração com nossa confeiteira.
                </p>
              </div>

              <div className="card-bistro space-y-2 p-5 text-xs text-[var(--text-secondary)]">
                <p className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                  <Calendar className="h-4 w-4 text-[var(--brand-gold)]" />
                  Quer celebrar no nosso salão?
                </p>
                <p>
                  Reserve uma mesa e servimos seu bolo fresquinho na hora dos parabéns!
                </p>
                <Link
                  href="/reservas"
                  className="btn-secondary mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
                >
                  <Users className="h-3.5 w-3.5" />
                  Reservar Mesa →
                </Link>
              </div>
            </aside>
          </div>
        )}
      </main>
    </CustomerNavShell>
  );
}
