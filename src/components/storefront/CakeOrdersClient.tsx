"use client";

import { useState } from "react";
import { CakeSlice, CheckCircle2 } from "lucide-react";
import { StorefrontShell } from "./StorefrontShell";
import { formatBRL, formatPhoneBR } from "@/lib/domain";
import type { StoreSettingsDto } from "@/lib/types";

const PRICE_PER_KG = 135;

export function CakeOrdersClient({ storeSettings }: { storeSettings: StoreSettingsDto }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [title, setTitle] = useState("Bolo Artesanal Red Velvet");
  const [weightKg, setWeightKg] = useState("2");
  const [flavor, setFlavor] = useState("Red Velvet de Cacau");
  const [filling, setFilling] = useState("Cream Cheese & Frutas Vermelhas");
  const [deliveryDate, setDeliveryDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  );
  const [deliverySlot, setDeliverySlot] = useState("15:00");
  const [themeNotes, setThemeNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneCode, setDoneCode] = useState<string | null>(null);

  const estimated = Math.max(1, Number(weightKg) || 1) * PRICE_PER_KG;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cakes/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: phone.trim(),
          title: title.trim(),
          weightKg: Number(weightKg) || 2,
          flavor: flavor.trim(),
          filling: filling.trim(),
          deliveryDate,
          deliverySlot,
          themeNotes: themeNotes.trim() || undefined,
          totalPrice: estimated,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao enviar encomenda.");
        return;
      }
      setDoneCode(json.cakeOrder.code);
    } finally {
      setBusy(false);
    }
  }

  return (
    <StorefrontShell storeSettings={storeSettings} isOpen={storeSettings.isDeliveryOpen}>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold sm:text-4xl">
            Encomendas de Bolos &amp; Tortas
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Sob medida para aniversários e eventos. Estimativa base de {formatBRL(PRICE_PER_KG)}/kg.
          </p>
        </div>

        {doneCode ? (
          <div className="surface-card space-y-3 p-6 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[var(--accent-success)]" />
            <h2 className="font-display text-2xl font-bold">Solicitação Registrada!</h2>
            <p className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
              Código {doneCode}
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Nossa confeitaria enviará o orçamento final e detalhes do sinal pelo WhatsApp.
            </p>
            <button
              type="button"
              onClick={() => setDoneCode(null)}
              className="btn-secondary mt-2 px-5 py-2.5 text-xs"
            >
              Nova Encomenda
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
                <input required value={name} onChange={(e) => setName(e.target.value)} className="input-field normal-case tracking-normal font-normal" />
              </label>
              <label className="field-label">
                WhatsApp *
                <input required value={phone} onChange={(e) => setPhone(formatPhoneBR(e.target.value))} className="input-field font-mono-num normal-case tracking-normal font-normal" />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="field-label sm:col-span-2">
                Título / Tema *
                <input required value={title} onChange={(e) => setTitle(e.target.value)} className="input-field normal-case tracking-normal font-normal" />
              </label>
              <label className="field-label">
                Peso (kg) *
                <input type="number" step="0.5" min="1" max="20" required value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="input-field font-mono-num" />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field-label">
                Massa / Sabor *
                <input required value={flavor} onChange={(e) => setFlavor(e.target.value)} className="input-field normal-case tracking-normal font-normal" />
              </label>
              <label className="field-label">
                Recheio *
                <input required value={filling} onChange={(e) => setFilling(e.target.value)} className="input-field normal-case tracking-normal font-normal" />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field-label">
                Data da Retirada/Entrega *
                <input type="date" required value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="input-field font-mono-num" />
              </label>
              <label className="field-label">
                Horário *
                <input type="time" required value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)} className="input-field font-mono-num" />
              </label>
            </div>
            <label className="field-label">
              Observações de Decoração
              <textarea value={themeNotes} onChange={(e) => setThemeNotes(e.target.value)} rows={3} placeholder="Cores, flores, mensagem no topo..." className="input-field normal-case tracking-normal font-normal" />
            </label>
            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] p-3.5 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold">
                <CakeSlice className="h-4 w-4 text-[var(--accent-primary)]" />
                Valor estimado
              </span>
              <span className="font-mono-num text-lg font-bold text-[var(--accent-primary)]">
                {formatBRL(estimated)}
              </span>
            </div>
            <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
              {busy ? "Enviando..." : "Solicitar Orçamento de Encomenda"}
            </button>
          </form>
        )}
      </div>
    </StorefrontShell>
  );
}
