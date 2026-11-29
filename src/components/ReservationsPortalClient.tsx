"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { CustomerNavShell } from "./CustomerNavShell";
import { buildWhatsAppLink } from "@/lib/domain";

interface ReservationsPortalClientProps {
  storeName: string;
  openingHours: string;
  address: string;
  phone: string;
  isDeliveryOpen: boolean;
  loggedCustomer: {
    name: string;
    phone: string;
  } | null;
}

const TIME_SLOTS = [
  "08:30",
  "10:00",
  "12:00",
  "13:30",
  "16:00",
  "18:30",
  "19:30",
  "20:30",
];

const AREAS = [
  { id: "QUALQUER", label: "Qualquer ambiente", desc: "A melhor mesa disponível" },
  { id: "SALAO", label: "Salão Principal", desc: "Climatizado perto da vitrine" },
  { id: "VARANDA", label: "Varanda Jardim", desc: "Ar livre & luz natural" },
  { id: "BALCAO", label: "Balcão Espresso", desc: "Vista para baristas e forno" },
] as const;

function defaultDateISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

interface ReservationConfirmation {
  code: string;
  customerName: string;
  partySize: number;
  reservedFor: string;
  tableName: string;
  tableArea: string;
}

export function ReservationsPortalClient({
  storeName,
  openingHours,
  address,
  phone,
  isDeliveryOpen,
  loggedCustomer,
}: ReservationsPortalClientProps) {
  const [customerName, setCustomerName] = useState(loggedCustomer?.name ?? "");
  const [customerPhone, setCustomerPhone] = useState(loggedCustomer?.phone ?? "");
  const [partySize, setPartySize] = useState(2);
  const [minDate, setMinDate] = useState("");
  const [date, setDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("19:30");

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const today = defaultDateISO();
      setMinDate(today);
      setDate((prev) => prev || today);
    });
    return () => cancelAnimationFrame(rafId);
  }, []);
  const [preferredArea, setPreferredArea] = useState<
    "QUALQUER" | "SALAO" | "VARANDA" | "BALCAO"
  >("SALAO");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ReservationConfirmation | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const formattedDate = date.split("-").reverse().join("/");
      const reservedFor = `${formattedDate} ${timeSlot}`;

      const res = await fetch("/api/reservations/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          partySize,
          reservedFor,
          preferredArea,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível confirmar sua reserva.");
        return;
      }
      setConfirmed(json.reservation as ReservationConfirmation);
    } catch {
      setError("Erro de conexão ao enviar reserva. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CustomerNavShell
      storeName={storeName}
      openingHours={openingHours}
      isDeliveryOpen={isDeliveryOpen}
      subtitle="Reserva de Mesas Online"
    >
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Hero */}
        <section className="fm-hero-oven animate-cafe-rise rounded-3xl p-6 text-[#F7F1E8] sm:p-8">
          <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#FDE6D8]">
                <Sparkles className="h-3.5 w-3.5 text-[#E0A94E]" />
                Confirmação instantânea no salão
              </span>
              <h1 className="font-display text-2xl font-bold text-white sm:text-4xl">
                Reserve sua Mesa
              </h1>
              <p className="max-w-xl text-xs text-stone-300 sm:text-sm">
                Café da manhã artesanal, brunch de fim de semana ou jantar à luz de
                fornalha. Escolha o ambiente, data e número de lugares.
              </p>
            </div>
            <div className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-4 py-3 text-xs text-stone-200 backdrop-blur-xs">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#E0A94E]" />
                {openingHours}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#E2633B]" />
                {address}
              </span>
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
                Código {confirmed.code}
              </span>
              <h2 className="font-display mt-2 text-2xl font-bold">
                Mesa reservada, {confirmed.customerName}!
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Nossa equipe de salão já recebeu sua reserva e preparará seu espaço.
              </p>
            </div>

            <div className="grid gap-3 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-4 text-left text-xs sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Data &amp; Horário
                </p>
                <p className="font-mono-num mt-0.5 text-sm font-bold">
                  {confirmed.reservedFor}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Pessoas
                </p>
                <p className="mt-0.5 text-sm font-bold">
                  {confirmed.partySize}{" "}
                  {confirmed.partySize === 1 ? "pessoa" : "pessoas"}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Mesa / Ambiente
                </p>
                <p className="mt-0.5 text-sm font-bold">
                  {confirmed.tableName} ({confirmed.tableArea})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              <a
                href={
                  buildWhatsAppLink(
                    phone,
                    `Olá ${storeName}! Acabei de fazer a reserva ${confirmed.code} para ${confirmed.partySize} pessoa(s) em ${confirmed.reservedFor} em nome de ${confirmed.customerName}.`,
                  ) ?? undefined
                }
                target="_blank"
                rel="noreferrer"
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                <Phone className="h-3.5 w-3.5" />
                Enviar comprovante no WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setConfirmed(null)}
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Fazer outra reserva
              </button>
              <Link
                href="/delivery"
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Ver Cardápio
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Booking Form */}
            <form
              onSubmit={handleSubmit}
              className="card-bistro space-y-5 p-5 sm:p-6 lg:col-span-8"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-warm)] pb-3">
                <h2 className="font-display flex items-center gap-2 text-lg font-bold">
                  <CalendarDays className="h-5 w-5 text-[var(--accent-primary)]" />
                  Detalhes da Reserva
                </h2>
                <span className="chip fm-badge-ember">Sem taxa de reserva</span>
              </div>

              {/* Party size selector */}
              <div className="space-y-2">
                <label className="field-label">Quantas pessoas?</label>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPartySize(n)}
                      className={`font-mono-num min-h-10 min-w-12 rounded-xl border px-3 text-xs font-bold transition ${
                        partySize === n
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white shadow-xs"
                          : "border-[var(--border-warm)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                      }`}
                    >
                      {n} {n === 1 ? "lugar" : "lugares"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date & Time */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">
                  Data *
                  <input
                    type="date"
                    required
                    min={minDate || undefined}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="input-field font-mono-num"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="field-label">Horário *</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setTimeSlot(slot)}
                        className={`font-mono-num min-h-9 rounded-lg border text-xs font-semibold transition ${
                          timeSlot === slot
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Area preference */}
              <div className="space-y-2">
                <span className="field-label">Preferência de ambiente</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {AREAS.map((area) => {
                    const active = preferredArea === area.id;
                    return (
                      <button
                        key={area.id}
                        type="button"
                        onClick={() => setPreferredArea(area.id)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/70"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          {area.label}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {area.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contact info */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field-label">
                  Seu nome completo *
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ex: Juliana Mendes"
                    className="input-field"
                  />
                </label>
                <label className="field-label">
                  WhatsApp / Telefone *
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

              <label className="field-label">
                Observações especiais (opcional)
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Aniversário com vela, cadeirão infantil, alergia a nozes..."
                  className="input-field resize-none"
                />
              </label>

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
                <UtensilsCrossed className="h-4 w-4" />
                {busy ? "Confirmando reserva..." : "Confirmar Reserva Agora"}
              </button>
            </form>

            {/* Helpful Info Sidebar */}
            <aside className="space-y-4 lg:col-span-4">
              <div className="card-bistro space-y-3 p-5">
                <h3 className="font-display flex items-center gap-2 text-base font-bold">
                  <Users className="h-4 w-4 text-[var(--brand-gold)]" />
                  Como funciona
                </h3>
                <ul className="space-y-2.5 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] text-[10px] font-bold text-[var(--accent-primary)]">
                      1
                    </span>
                    <span>
                      Tolerância de <strong>15 minutos</strong> após o horário agendado.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] text-[10px] font-bold text-[var(--accent-primary)]">
                      2
                    </span>
                    <span>
                      Ao chegar, escaneie o <strong>QR Code da mesa</strong> para pedir
                      direto do celular se preferir.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] text-[10px] font-bold text-[var(--accent-primary)]">
                      3
                    </span>
                    <span>
                      Para eventos acima de 12 pessoas, fale conosco pelo WhatsApp{" "}
                      <strong>{phone}</strong>.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="card-bistro space-y-2.5 p-5">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Vai comemorar aniversário?
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Encomende um bolo artesanal personalizado para servirmos direto na sua
                  mesa!
                </p>
                <Link
                  href="/encomendas"
                  className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
                >
                  Encomendar Bolo Artesanal →
                </Link>
              </div>
            </aside>
          </div>
        )}
      </main>
    </CustomerNavShell>
  );
}
