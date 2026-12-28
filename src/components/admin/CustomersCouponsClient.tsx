"use client";

import { useState } from "react";
import { MessageSquare, Plus, Star, Tag, Trash2, Users } from "lucide-react";
import { formatBRL, LOYALTY_TIER_META } from "@/lib/domain";
import type { CustomerProfileDto, OrderReviewDto, PromoCouponDto } from "@/lib/types";

export function CustomersCouponsClient({
  initialCustomers,
  initialCoupons,
  initialReviews,
}: {
  initialCustomers: CustomerProfileDto[];
  initialCoupons: PromoCouponDto[];
  initialReviews: OrderReviewDto[];
}) {
  const [coupons, setCoupons] = useState(initialCoupons);
  const [reviews, setReviews] = useState(initialReviews);
  const [couponForm, setCouponForm] = useState({
    code: "",
    label: "",
    type: "PERCENT",
    value: "10",
    minOrder: "30",
    applicableChannel: "ALL",
    firstOrderOnly: false,
  });
  const [replyDraft, setReplyDraft] = useState<Record<number, string>>({});

  async function refresh() {
    const [cRes, rRes] = await Promise.all([
      fetch("/api/admin/coupons", { cache: "no-store" }),
      fetch("/api/admin/reviews", { cache: "no-store" }),
    ]);
    if (cRes.ok) setCoupons((await cRes.json()).coupons ?? []);
    if (rRes.ok) setReviews((await rRes.json()).reviews ?? []);
  }

  async function addCoupon(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: couponForm.code.toUpperCase(),
        label: couponForm.label,
        type: couponForm.type,
        value: Number(couponForm.value) || 0,
        minOrder: Number(couponForm.minOrder) || 0,
        applicableChannel: couponForm.applicableChannel,
        firstOrderOnly: couponForm.firstOrderOnly,
      }),
    });
    if (res.ok) {
      setCouponForm({ code: "", label: "", type: "PERCENT", value: "10", minOrder: "30", applicableChannel: "ALL", firstOrderOnly: false });
      await refresh();
    }
  }

  async function sendReply(id: number) {
    const txt = replyDraft[id]?.trim();
    if (!txt) return;
    await fetch("/api/admin/reviews", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, replyText: txt }),
    });
    await refresh();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Clientes, Cupons &amp; Avaliações</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          CRM do Clube Fidelidade, promoções com regras por canal e respostas às avaliações.
        </p>
      </div>

      {/* CRM */}
      <section className="surface-card overflow-x-auto">
        <div className="border-b border-[var(--border-warm)] px-4 py-3">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold">
            <Users className="h-4 w-4 text-[var(--accent-primary)]" /> Clientes ({initialCustomers.length})
          </h2>
        </div>
        <table className="data-table">
          <thead>
            <tr><th>Cliente</th><th>Telefone</th><th>Nível</th><th>Pontos</th><th>Total Gasto</th></tr>
          </thead>
          <tbody>
            {initialCustomers.map((c) => (
              <tr key={c.id}>
                <td className="font-bold">{c.name}</td>
                <td className="font-mono-num text-xs">{c.phone}</td>
                <td><span className="badge bg-[var(--brand-gold-soft)] text-[var(--brand-gold)]">{LOYALTY_TIER_META[c.loyaltyTier].label}</span></td>
                <td className="font-mono-num font-bold text-[var(--accent-primary)]">{c.loyaltyPoints} pts</td>
                <td className="font-mono-num font-bold">{formatBRL(c.totalSpent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Coupons */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card overflow-x-auto lg:col-span-7">
          <div className="border-b border-[var(--border-warm)] px-4 py-3">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold">
              <Tag className="h-4 w-4 text-[var(--accent-primary)]" /> Cupons Promocionais
            </h2>
          </div>
          <table className="data-table">
            <thead>
              <tr><th>Código</th><th>Regra</th><th>Usos</th><th></th></tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono-num font-bold">{c.code}</td>
                  <td className="text-xs">
                    <p>{c.label}</p>
                    <p className="text-[var(--text-muted)]">Mín: {formatBRL(c.minOrder)} · {c.applicableChannel}{c.firstOrderOnly ? " · 1º pedido" : ""}</p>
                  </td>
                  <td className="font-mono-num">{c.usageCount}</td>
                  <td>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/admin/coupons?id=${c.id}`, { method: "DELETE" });
                        await refresh();
                      }}
                      className="text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={addCoupon} className="surface-card space-y-3 p-5 lg:col-span-5">
          <h3 className="font-display text-lg font-bold">Criar Cupom</h3>
          <input required value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} placeholder="Código (ex.: CAFE15)" className="input-field font-mono-num uppercase py-2 text-xs" />
          <input required value={couponForm.label} onChange={(e) => setCouponForm({ ...couponForm, label: e.target.value })} placeholder="Descrição (ex.: 15% OFF)" className="input-field py-2 text-xs" />
          <div className="grid grid-cols-3 gap-2">
            <select value={couponForm.type} onChange={(e) => setCouponForm({ ...couponForm, type: e.target.value })} className="input-field py-2 text-xs">
              <option value="PERCENT">%</option>
              <option value="FIXED">R$</option>
              <option value="FREE_DELIVERY">Frete</option>
            </select>
            <input type="number" value={couponForm.value} onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })} placeholder="Valor" className="input-field font-mono-num py-2 text-xs" />
            <input type="number" value={couponForm.minOrder} onChange={(e) => setCouponForm({ ...couponForm, minOrder: e.target.value })} placeholder="Mínimo" className="input-field font-mono-num py-2 text-xs" />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={couponForm.firstOrderOnly} onChange={(e) => setCouponForm({ ...couponForm, firstOrderOnly: e.target.checked })} />
            Válido apenas para o primeiro pedido
          </label>
          <button type="submit" className="btn-primary h-10 w-full text-xs"><Plus className="h-4 w-4" /> Criar Cupom</button>
        </form>
      </div>

      {/* Reviews */}
      <section className="space-y-3">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold">
          <MessageSquare className="h-5 w-5 text-[var(--accent-primary)]" /> Avaliações
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {reviews.map((r) => (
            <article key={r.id} className="surface-card space-y-2.5 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold">{r.customerName} ({r.orderCode})</span>
                <span className="flex text-amber-500">
                  {Array.from({ length: r.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  ))}
                </span>
              </div>
              <p className="text-[var(--text-secondary)]">“{r.comment || "Sem comentário."}”</p>
              {r.replyText ? (
                <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5 text-[11px]">
                  <strong>Resposta da loja:</strong> {r.replyText}
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={replyDraft[r.id] ?? ""}
                    onChange={(e) => setReplyDraft({ ...replyDraft, [r.id]: e.target.value })}
                    placeholder="Responder cliente..."
                    className="input-field py-1.5 text-xs"
                  />
                  <button type="button" onClick={() => sendReply(r.id)} className="btn-secondary shrink-0 px-3 text-xs">Enviar</button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
