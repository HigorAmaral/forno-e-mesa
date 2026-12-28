"use client";

import { useState } from "react";
import { CalendarDays, CheckCircle2, Clock, Users } from "lucide-react";
import { StorefrontShell } from "./StorefrontShell";
import { formatPhoneBR } from "@/lib/domain";
import type { StoreSettingsDto } from "@/lib/types";

export function ReservationsClient({ storeSettings }: { storeSettings: StoreSettingsDto }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("19:30");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneCode, setDoneCode] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reservations/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: phone.trim(),
          partySize: Number(partySize) || 2,
          reservedFor: `${date} ${time}`,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao solicitar reserva.");
        return;
      }
      setDoneCode(json.reservation.code);
    } finally {
      setBusy(false);
    }
  }

  return (
    <StorefrontShell storeSettings={storeSettings} isOpen={storeSettings.isDeliveryOpen}>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold sm:text-4xl">Reserve sua Mesa</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Garanta seu lugar no salão ou varanda para brunch, café especial ou jantar no bistrô.
          </p>
        </div>

        {doneCode ? (
          <div className="surface-card space-y-3 p-6 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[var(--accent-success)]" />
            <h2 className="font-display text-2xl font-bold">Reserva Solicitada!</h2>
            <p className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
              Protocolo {doneCode}
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Nossa equipe confirmará seu horário pelo WhatsApp <strong>{phone}</strong> em breve.
            </p>
            <button
              type="button"
              onClick={() => {
                setDoneCode(null);
                setName("");
                setPhone("");
                setNotes("");
              }}
              className="btn-secondary mt-2 px-5 py-2.5 text-xs"
            >
              Fazer outra reserva
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="surface-card space-y-4 p-6">
            {error && (
              <div className="rounded-xl bg-[var(--accent-danger-soft)] p-3 text-xs font-semibold text-[var(--accent-danger)]">
                {error}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field-label">
                Seu Nome *
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-field normal-case tracking-normal font-normal"
                  placeholder="Nome completo"
                />
              </label>
              <label className="field-label">
                WhatsApp *
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                  className="input-field font-mono-num normal-case tracking-normal font-normal"
                  placeholder="(11) 99999-9999"
                />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="field-label">
                <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Data *</span>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input-field font-mono-num"
                />
              </label>
              <label className="field-label">
                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> Horário *</span>
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="input-field font-mono-num"
                />
              </label>
              <label className="field-label">
                <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> Pessoas *</span>
                <input
                  type="number"
                  min={1}
                  max={25}
                  required
                  value={partySize}
                  onChange={(e) => setPartySize(e.target.value)}
                  className="input-field font-mono-num"
                />
              </label>
            </div>
            <label className="field-label">
              Preferências / Ocasião
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Ex.: aniversário, mesa na varanda, cadeirinha infantil..."
                className="input-field normal-case tracking-normal font-normal"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
              {busy ? "Enviando..." : "Solicitar Reserva"}
            </button>
          </form>
        )}
      </div>
    </StorefrontShell>
  );
}
