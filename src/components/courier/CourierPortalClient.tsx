"use client";

import { useCallback, useEffect, useState } from "react";
import { Bike, MapPin, Navigation, Phone, RefreshCw } from "lucide-react";
import { formatBRL } from "@/lib/domain";
import type { CourierDeliveryDto } from "@/server/services/courier-portal.service";

interface PortalData {
  courier: { id: number; name: string; vehicle: string };
  city: string;
  storeName: string;
  pendingTotal: number;
  deliveries: CourierDeliveryDto[];
}

const METHODS = [
  { v: "DINHEIRO", l: "Dinheiro" },
  { v: "PIX", l: "PIX" },
  { v: "CREDITO", l: "Crédito" },
  { v: "DEBITO", l: "Débito" },
] as const;

export function CourierPortalClient({ token, initial }: { token: string; initial: PortalData }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<Record<number, string>>({});

  const reload = useCallback(async () => {
    const res = await fetch(`/api/courier/${token}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, [token]);

  useEffect(() => {
    const t = setInterval(() => void reload(), 20000);
    return () => clearInterval(t);
  }, [reload]);

  async function act(d: CourierDeliveryDto, action: "DISPATCH" | "DELIVER") {
    setBusy(d.id);
    setError(null);
    try {
      const res = await fetch(`/api/courier/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: d.id, action, collectMethod: method[d.id] ?? (d.paymentMethod && d.paymentMethod !== "MISTO" ? d.paymentMethod : "DINHEIRO") }),
      });
      const j = await res.json();
      if (!res.ok) setError(j.error ?? "Erro ao atualizar.");
      else setData(j);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-md space-y-4 p-4">
      <header className="surface-card flex items-center justify-between p-4">
        <div>
          <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">{data.storeName}</p>
          <h1 className="font-display flex items-center gap-2 text-xl font-bold"><Bike className="h-5 w-5 text-[var(--accent-primary)]" /> Olá, {data.courier.name}</h1>
          <p className="text-xs text-[var(--text-secondary)]">A receber (corridas em aberto): <strong>{formatBRL(data.pendingTotal)}</strong></p>
        </div>
        <button type="button" onClick={() => void reload()} className="btn-secondary h-10 w-10" aria-label="Atualizar"><RefreshCw className="h-4 w-4" /></button>
      </header>

      {error && <div className="rounded-xl bg-[var(--accent-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--accent-danger)]">{error}</div>}

      {data.deliveries.length === 0 && (
        <div className="surface-card p-6 text-center text-sm text-[var(--text-secondary)]">Nenhuma entrega atribuída a você agora.</div>
      )}

      {data.deliveries.map((d) => {
        const dest = encodeURIComponent([d.address, d.neighborhood, data.city].filter(Boolean).join(", "));
        const toPay = d.paymentStatus !== "PAGO";
        return (
          <article key={d.id} className="surface-card space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono-num text-sm font-bold">{d.code}</p>
                <p className="text-sm font-bold">{d.customerName ?? "Cliente"}</p>
              </div>
              <span className="badge bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]">
                {d.deliveryStatus === "SAIU_ENTREGA" ? "Em rota" : d.deliveryStatus === "PRONTO" ? "Pronto p/ retirar" : "Em preparo"}
              </span>
            </div>
            <p className="flex items-start gap-1.5 text-sm"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {d.address ?? "Endereço não informado"}{d.neighborhood ? ` — ${d.neighborhood}` : ""}</p>
            <div className="grid grid-cols-3 gap-2">
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${dest}`} target="_blank" rel="noreferrer" className="btn-secondary h-10 text-xs"><Navigation className="h-3.5 w-3.5" /> Maps</a>
              <a href={`https://waze.com/ul?q=${dest}&navigate=yes`} target="_blank" rel="noreferrer" className="btn-secondary h-10 text-xs"><Navigation className="h-3.5 w-3.5" /> Waze</a>
              {d.customerPhone ? <a href={`tel:${d.customerPhone}`} className="btn-secondary h-10 text-xs"><Phone className="h-3.5 w-3.5" /> Ligar</a> : <span />}
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
              <p>{d.itemsCount} item(ns) · Total <strong className="font-mono-num">{formatBRL(d.total)}</strong> · Sua taxa <strong className="font-mono-num">{formatBRL(d.courierFee)}</strong></p>
              {toPay ? (
                <p className="mt-1 font-bold text-[var(--accent-danger)]">
                  COBRAR NA ENTREGA {d.paymentMethod ? `(${d.paymentMethod})` : ""}{d.changeFor ? ` · troco para ${formatBRL(d.changeFor)}` : ""}
                </p>
              ) : (
                <p className="mt-1 font-bold text-[var(--accent-success)]">Já pago — não cobrar.</p>
              )}
            </div>
            {d.deliveryStatus === "SAIU_ENTREGA" ? (
              <div className="space-y-2">
                {toPay && (
                  <select
                    value={method[d.id] ?? (d.paymentMethod && d.paymentMethod !== "MISTO" ? d.paymentMethod : "DINHEIRO")}
                    onChange={(e) => setMethod({ ...method, [d.id]: e.target.value })}
                    className="input-field py-2 text-sm"
                    aria-label="Forma de pagamento recebida"
                  >
                    {METHODS.map((m) => (<option key={m.v} value={m.v}>{m.l}</option>))}
                  </select>
                )}
                <button type="button" disabled={busy === d.id} onClick={() => act(d, "DELIVER")} className="btn-primary h-12 w-full text-sm">
                  {toPay ? "Entregue e recebido" : "Marcar como entregue"}
                </button>
              </div>
            ) : (
              <button type="button" disabled={busy === d.id || d.deliveryStatus !== "PRONTO"} onClick={() => act(d, "DISPATCH")} className="btn-primary h-12 w-full text-sm">
                {d.deliveryStatus === "PRONTO" ? "Saí para entrega" : "Aguardando ficar pronto…"}
              </button>
            )}
          </article>
        );
      })}
    </main>
  );
}
