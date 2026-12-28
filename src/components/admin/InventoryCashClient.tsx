"use client";

import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Boxes, Printer, Wallet } from "lucide-react";
import { formatBRL, summarizeCashMovements } from "@/lib/domain";
import type { CashSessionDto, IngredientDto, StockMovementDto } from "@/lib/types";

type LossProduct = { id: number; name: string; stockQty: number };

export function InventoryCashClient({
  initialIngredients,
  initialProducts,
  initialMovements,
  initialOpenCash,
  initialSessions,
}: {
  initialIngredients: IngredientDto[];
  initialProducts: LossProduct[];
  initialMovements: StockMovementDto[];
  initialOpenCash: CashSessionDto | null;
  initialSessions: CashSessionDto[];
}) {
  const [ingredients, setIngredients] = useState(initialIngredients);
  const [movements, setMovements] = useState(initialMovements);
  const [products, setProducts] = useState(initialProducts);
  const [target, setTarget] = useState<"ingredient" | "product">("ingredient");
  const [productId, setProductId] = useState(String(initialProducts[0]?.id ?? ""));
  const [printSession, setPrintSession] = useState<CashSessionDto | null>(null);
  const [openCash, setOpenCash] = useState<CashSessionDto | null>(initialOpenCash);
  const [sessions, setSessions] = useState<CashSessionDto[]>(initialSessions);
  const [mvDraft, setMvDraft] = useState({ ingredientId: String(initialIngredients[0]?.id ?? ""), type: "ENTRADA", qtyDelta: "5", reason: "Reposição fornecedor" });
  const [openingVal, setOpeningVal] = useState("250");
  const [closingVal, setClosingVal] = useState("");
  const [cashMv, setCashMv] = useState({ movementType: "SANGRIA", amount: "50", description: "Pagamento motoboy" });
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  async function refresh() {
    const [invRes, cashRes] = await Promise.all([
      fetch("/api/admin/inventory", { cache: "no-store" }),
      fetch("/api/admin/cash", { cache: "no-store" }),
    ]);
    if (invRes.ok) {
      const j = await invRes.json();
      setIngredients(j.ingredients ?? []);
      setMovements(j.movements ?? []);
      setProducts(j.products ?? []);
    }
    if (cashRes.ok) {
      const j = await cashRes.json();
      setOpenCash(j.openSession ?? null);
      setSessions(j.sessions ?? []);
    }
  }

  async function submitMovement(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "movement",
        ...(target === "product" ? { productId: Number(productId) } : { ingredientId: Number(mvDraft.ingredientId) }),
        type: mvDraft.type,
        qtyDelta: Number(mvDraft.qtyDelta) || 0,
        reason: mvDraft.reason,
      }),
    });
    if (res.ok) {
      flash("Movimentação de estoque registrada.");
      await refresh();
    }
  }

  async function runCash(body: Record<string, unknown>, msg: string) {
    const res = await fetch("/api/admin/cash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json();
    if (!res.ok) {
      flash(j.error ?? "Erro no caixa.");
      return;
    }
    flash(msg);
    await refresh();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Estoque &amp; Frente de Caixa</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Entradas, perdas, auditoria de movimentações e fechamento cego de caixa com quebra/sobra.
        </p>
      </div>

      {toast && <div className="rounded-xl bg-[var(--accent-success-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent-success)]">{toast}</div>}

      {/* Cash Register */}
      <section className="surface-card space-y-4 p-5">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold">
          <Wallet className="h-5 w-5 text-[var(--accent-primary)]" /> Turno de Caixa
        </h2>
        {openCash ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[var(--bg-elevated)] p-3">
                  <p className="text-[var(--text-muted)]">Fundo Inicial</p>
                  <p className="font-mono-num text-lg font-bold">{formatBRL(openCash.openingAmount)}</p>
                </div>
                <div className="rounded-xl bg-[var(--accent-primary-soft)] p-3">
                  <p className="text-[var(--accent-primary)]">Esperado em Gaveta</p>
                  <p className="font-mono-num text-lg font-bold text-[var(--accent-primary)]">{formatBRL(openCash.expectedAmount)}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <select value={cashMv.movementType} onChange={(e) => setCashMv({ ...cashMv, movementType: e.target.value })} className="input-field w-36 py-2 text-xs">
                  <option value="SANGRIA">Sangria (-)</option>
                  <option value="SUPRIMENTO">Suprimento (+)</option>
                </select>
                <input type="number" step="0.5" value={cashMv.amount} onChange={(e) => setCashMv({ ...cashMv, amount: e.target.value })} className="input-field font-mono-num w-24 py-2 text-xs" />
                <input value={cashMv.description} onChange={(e) => setCashMv({ ...cashMv, description: e.target.value })} placeholder="Motivo" className="input-field flex-1 py-2 text-xs" />
                <button
                  type="button"
                  onClick={() => runCash({ action: "MOVEMENT", movementType: cashMv.movementType, amount: Number(cashMv.amount), description: cashMv.description }, "Movimentação registrada.")}
                  className="btn-secondary h-9 px-3 text-xs"
                >
                  Lançar
                </button>
              </div>

              <div className="flex items-end gap-2 border-t border-[var(--border-warm)] pt-3">
                <label className="field-label flex-1">
                  Contagem Real p/ Fechamento Cego (R$)
                  <input type="number" step="0.01" value={closingVal} onChange={(e) => setClosingVal(e.target.value)} placeholder="Informe o valor contado" className="input-field font-mono-num py-2" />
                </label>
                <button
                  type="button"
                  onClick={() => setPrintSession(openCash)}
                  className="btn-secondary h-10 px-3 text-xs"
                  title="Imprimir parcial (X)"
                >
                  <Printer className="h-3.5 w-3.5" /> Parcial
                </button>
                <button
                  type="button"
                  onClick={() => runCash({ action: "CLOSE", closingAmount: Number(closingVal) || 0 }, "Turno de caixa fechado!")}
                  className="btn-primary h-10 px-4 text-xs"
                >
                  Fechar Caixa
                </button>
              </div>
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto text-xs">
              {openCash.movements.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="flex items-center gap-1.5">
                    {m.type === "SANGRIA" || m.type === "ESTORNO" ? (
                      <ArrowDownCircle className="h-3.5 w-3.5 text-[var(--accent-danger)]" />
                    ) : (
                      <ArrowUpCircle className="h-3.5 w-3.5 text-[var(--accent-success)]" />
                    )}
                    {m.description}
                  </span>
                  <span className="font-mono-num font-bold">{formatBRL(m.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-end gap-3">
            <label className="field-label w-44">
              Fundo de Caixa (R$)
              <input type="number" value={openingVal} onChange={(e) => setOpeningVal(e.target.value)} className="input-field font-mono-num py-2" />
            </label>
            <button type="button" onClick={() => runCash({ action: "OPEN", openingAmount: Number(openingVal) || 0 }, "Caixa aberto!")} className="btn-primary h-10 px-5 text-xs">
              Abrir Novo Turno
            </button>
          </div>
        )}

        {sessions.filter((s) => s.status === "FECHADO").length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-warm)] pt-3 text-xs text-[var(--text-secondary)]">
            <button type="button" onClick={() => setPrintSession(sessions.find((s) => s.status === "FECHADO") ?? null)} className="btn-secondary order-2 h-8 px-3 text-[11px]"><Printer className="h-3.5 w-3.5" /> Imprimir último fechamento</button>
            <span>
            Último fechamento: esperado <strong>{formatBRL(sessions.find((s) => s.status === "FECHADO")?.expectedAmount ?? 0)}</strong> · contado <strong>{formatBRL(sessions.find((s) => s.status === "FECHADO")?.closingAmount ?? 0)}</strong> · diferença <strong>{formatBRL(sessions.find((s) => s.status === "FECHADO")?.difference ?? 0)}</strong></span>
          </div>
        )}
      </section>

      {/* Ingredients + Movements */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card overflow-x-auto lg:col-span-7">
          <div className="border-b border-[var(--border-warm)] px-4 py-3">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold">
              <Boxes className="h-4 w-4 text-[var(--accent-primary)]" /> Insumos
            </h2>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Insumo</th>
                <th>Atual</th>
                <th>Mínimo</th>
                <th>Custo Unit.</th>
              </tr>
            </thead>
            <tbody>
              {ingredients.map((i) => {
                const low = i.currentQty <= i.minQty;
                return (
                  <tr key={i.id}>
                    <td className="font-bold">{i.name}</td>
                    <td className={`font-mono-num font-bold ${low ? "text-[var(--accent-danger)]" : ""}`}>
                      {i.currentQty} {i.unit}
                    </td>
                    <td className="font-mono-num text-[var(--text-muted)]">{i.minQty} {i.unit}</td>
                    <td className="font-mono-num">{formatBRL(i.costPerUnit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <form onSubmit={submitMovement} className="surface-card space-y-3 p-5">
            <h3 className="font-display text-lg font-bold">Lançar Movimentação</h3>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setTarget("ingredient")} className={`h-8 rounded-lg text-[11px] font-bold ${target === "ingredient" ? "btn-primary" : "btn-secondary"}`}>Insumo</button>
              <button type="button" onClick={() => setTarget("product")} className={`h-8 rounded-lg text-[11px] font-bold ${target === "product" ? "btn-primary" : "btn-secondary"}`}>Produto pronto (sobras)</button>
            </div>
            {target === "ingredient" ? (
              <select value={mvDraft.ingredientId} onChange={(e) => setMvDraft({ ...mvDraft, ingredientId: e.target.value })} className="input-field py-2 text-xs">
                {ingredients.map((i) => (<option key={i.id} value={i.id}>{i.name} ({i.unit})</option>))}
              </select>
            ) : (
              <select value={productId} onChange={(e) => setProductId(e.target.value)} className="input-field py-2 text-xs">
                {products.map((p) => (<option key={p.id} value={p.id}>{p.name} (estoque {p.stockQty})</option>))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2">
              <select value={mvDraft.type} onChange={(e) => setMvDraft({ ...mvDraft, type: e.target.value })} className="input-field py-2 text-xs">
                <option value="ENTRADA">Entrada (+)</option>
                <option value="PERDA">Perda / Quebra (-)</option>
                <option value="AJUSTE">Ajuste Manual</option>
              </select>
              <input type="number" step="0.1" value={mvDraft.qtyDelta} onChange={(e) => setMvDraft({ ...mvDraft, qtyDelta: e.target.value })} className="input-field font-mono-num py-2 text-xs" />
            </div>
            <input required value={mvDraft.reason} onChange={(e) => setMvDraft({ ...mvDraft, reason: e.target.value })} placeholder="Motivo" className="input-field py-2 text-xs" />
            <button type="submit" className="btn-primary h-9 w-full text-xs">Registrar no Kardex</button>
          </form>

          <div className="surface-card max-h-60 overflow-y-auto p-4 text-xs">
            <p className="mb-2 font-bold uppercase tracking-wider text-[var(--text-muted)]">Histórico Kardex</p>
            <div className="space-y-1.5">
              {movements.slice(0, 15).map((m) => (
                <div key={m.id} className="flex justify-between gap-2 border-b border-[var(--border-warm)] pb-1.5">
                  <span className="truncate">
                    <strong>[{m.type}]</strong> {m.ingredientName ?? m.productName}
                  </span>
                  <span className={`font-mono-num font-bold ${m.qtyDelta < 0 ? "text-[var(--accent-danger)]" : "text-[var(--accent-success)]"}`}>
                    {m.qtyDelta > 0 ? "+" : ""}{m.qtyDelta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {printSession && <CashCloseModal session={printSession} onClose={() => setPrintSession(null)} />}
    </div>
  );
}

function CashCloseModal({ session, onClose }: { session: CashSessionDto; onClose: () => void }) {
  const totals = summarizeCashMovements(session.movements);
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR") : "—");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="animate-modal flex max-h-[92vh] w-full max-w-sm flex-col rounded-2xl bg-white shadow-xl">
        <div id="print-receipt-area" className="flex-1 overflow-y-auto p-5 font-mono text-[12px] leading-5 text-black">
          <p className="text-center text-sm font-bold">FORNO &amp; MESA</p>
          <p className="text-center font-bold">{session.status === "ABERTO" ? "PARCIAL DE CAIXA (X)" : "FECHAMENTO DE CAIXA (Z)"}</p>
          <p className="text-center">Turno #{session.id}</p>
          <hr className="my-2 border-dashed border-black" />
          <p>Aberto por: {session.openedBy}</p>
          <p>Abertura: {fmt(session.openedAt)}</p>
          {session.closedAt && <p>Fechado por: {session.closedBy}</p>}
          {session.closedAt && <p>Fechamento: {fmt(session.closedAt)}</p>}
          <hr className="my-2 border-dashed border-black" />
          <Row l="Fundo inicial" v={formatBRL(session.openingAmount)} />
          {Object.entries(totals.byMethod).map(([m, v]) => (<Row key={m} l={`Vendas ${m}`} v={formatBRL(v)} />))}
          <Row l="Total vendas" v={formatBRL(totals.salesTotal)} bold />
          <Row l="Suprimentos (+)" v={formatBRL(totals.suprimentos)} />
          <Row l="Sangrias (-)" v={formatBRL(totals.sangrias)} />
          <hr className="my-2 border-dashed border-black" />
          <Row l="Esperado em gaveta" v={formatBRL(session.expectedAmount)} bold />
          {session.closingAmount !== null && <Row l="Contado" v={formatBRL(session.closingAmount)} />}
          {session.difference !== null && <Row l={session.difference < 0 ? "QUEBRA" : session.difference > 0 ? "SOBRA" : "Diferença"} v={formatBRL(session.difference)} bold />}
          {session.notes && <p className="mt-2">Obs: {session.notes}</p>}
          <hr className="my-2 border-dashed border-black" />
          <p className="mt-6 text-center">______________________________</p>
          <p className="text-center">Assinatura do responsável</p>
        </div>
        <div className="flex gap-2 border-t p-3">
          <button type="button" onClick={onClose} className="btn-secondary h-10 flex-1 text-xs">Fechar</button>
          <button type="button" onClick={() => window.print()} className="btn-primary h-10 flex-1 text-xs"><Printer className="h-4 w-4" /> Imprimir 80mm</button>
        </div>
      </div>
    </div>
  );
}

function Row({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return (
    <p className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}>
      <span>{l}</span>
      <span>{v}</span>
    </p>
  );
}
