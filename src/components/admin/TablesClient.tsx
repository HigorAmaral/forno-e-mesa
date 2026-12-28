"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Plus, Printer, QrCode, Receipt, Users, X } from "lucide-react";
import { formatBRL, splitBillAmount } from "@/lib/domain";
import { ReceiptPrintModal } from "@/components/ui/ReceiptPrintModal";
import type { DiningTableDto, OrderDto, StoreSettingsDto, TableReservationDto } from "@/lib/types";

export function TablesClient({
  initialTables,
  initialReservations,
  storeSettings,
}: {
  initialTables: DiningTableDto[];
  initialReservations: TableReservationDto[];
  storeSettings: StoreSettingsDto;
}) {
  const [tables, setTables] = useState<DiningTableDto[]>(initialTables);
  const [reservations, setReservations] = useState<TableReservationDto[]>(initialReservations);
  const [tab, setTab] = useState<"TABLES" | "RESERVATIONS">("TABLES");
  const [qrModal, setQrModal] = useState<{ tableName: string; url: string; dataUrl: string } | null>(null);
  const [splitPeople, setSplitPeople] = useState(2);
  const [receiptOrder, setReceiptOrder] = useState<OrderDto | null>(null);
  const [manageTarget, setManageTarget] = useState<{ tableName: string; tableNumber: number; order: OrderDto } | null>(null);
  const [payMethod, setPayMethod] = useState<"PIX" | "CREDITO" | "DEBITO" | "DINHEIRO" | "VALE_REFEICAO">("PIX");
  const [payDiscount, setPayDiscount] = useState("0");
  const [targetTableNum, setTargetTableNum] = useState<string>("");
  const [tableFeedback, setTableFeedback] = useState<string | null>(null);
  const [newTable, setNewTable] = useState({ number: String(initialTables.length + 1), name: `Mesa ${initialTables.length + 1}`, area: "SALAO", capacity: "4" });

  const refresh = useCallback(async () => {
    const [tRes, rRes] = await Promise.all([
      fetch("/api/admin/tables", { cache: "no-store" }),
      fetch("/api/admin/reservations", { cache: "no-store" }),
    ]);
    if (tRes.ok) setTables((await tRes.json()).tables ?? []);
    if (rRes.ok) setReservations((await rRes.json()).reservations ?? []);
  }, []);

  useEffect(() => {
    const onSse = () => void refresh();
    window.addEventListener("fm-sse-update", onSse);
    return () => window.removeEventListener("fm-sse-update", onSse);
  }, [refresh]);

  async function openQr(num: number) {
    const res = await fetch(`/api/admin/tables/${num}/qr`);
    if (res.ok) setQrModal(await res.json());
  }

  async function tableAction(num: number, body: Record<string, unknown>) {
    await fetch(`/api/tables/${num}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await refresh();
  }

  async function closeTableBill() {
    if (!manageTarget) return;
    const res = await fetch(`/api/admin/orders/${manageTarget.order.id}/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentMethod: payMethod, discount: Number(payDiscount) || 0 }),
    });
    const json = await res.json();
    if (!res.ok) {
      setTableFeedback(json.error ?? "Erro ao fechar conta.");
      return;
    }
    setManageTarget(null);
    setPayDiscount("0");
    setTableFeedback(null);
    setReceiptOrder(json.order as OrderDto);
    await refresh();
  }

  async function transferTableOrder() {
    if (!manageTarget || !targetTableNum) return;
    const res = await fetch(`/api/admin/orders/${manageTarget.order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TRANSFER_TABLE", targetTableNumber: Number(targetTableNum) }),
    });
    const json = await res.json();
    if (!res.ok) {
      setTableFeedback(json.error ?? "Erro ao transferir mesa.");
      return;
    }
    setManageTarget(null);
    setTargetTableNum("");
    setTableFeedback(null);
    await refresh();
  }

  async function createTable(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/tables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        number: Number(newTable.number),
        name: newTable.name,
        area: newTable.area,
        capacity: Number(newTable.capacity),
      }),
    });
    if (res.ok) {
      await refresh();
      setNewTable({ number: String(tables.length + 2), name: `Mesa ${tables.length + 2}`, area: "SALAO", capacity: "4" });
    }
  }

  async function updateResStatus(id: number, status: string) {
    await fetch("/api/admin/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Mesas, QR Code &amp; Reservas</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Controle de salão, chamados em tempo real, divisão de conta e placas QR imprimíveis.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-1">
          <button type="button" onClick={() => setTab("TABLES")} className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${tab === "TABLES" ? "bg-[var(--bg-surface)] shadow-sm" : "text-[var(--text-secondary)]"}`}>
            Salão ({tables.length})
          </button>
          <button type="button" onClick={() => setTab("RESERVATIONS")} className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${tab === "RESERVATIONS" ? "bg-[var(--bg-surface)] shadow-sm" : "text-[var(--text-secondary)]"}`}>
            Reservas ({reservations.length})
          </button>
        </div>
      </div>

      {tab === "TABLES" ? (
        <div className="space-y-6">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">Simular divisão por:</span>
            {[2, 3, 4, 6].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSplitPeople(n)}
                className={`rounded-lg px-2.5 py-1 font-mono-num font-bold ${
                  splitPeople === n ? "bg-[var(--accent-primary)] text-white" : "btn-secondary"
                }`}
              >
                {n}p
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tables.map((t) => {
              const order = t.activeOrders?.[0] ?? null;
              const alerting = Boolean(t.waiterCalledAt || t.billRequestedAt);
              return (
                <article
                  key={t.id}
                  className={`surface-card flex flex-col justify-between gap-3 p-4 ${
                    alerting ? "border-2 border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20" : ""
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-lg font-bold">{t.name}</h2>
                      <span
                        className={`badge ${
                          t.status === "LIVRE"
                            ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                            : t.status === "CONTA"
                              ? "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"
                              : "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Users className="h-3.5 w-3.5" /> {t.capacity} lugares · {t.area}
                    </p>

                    {t.waiterCalledAt && (
                      <button
                        type="button"
                        onClick={() => tableAction(t.number, { action: "DISMISS_WAITER" })}
                        className="flex w-full items-center justify-between rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <span className="flex items-center gap-1"><BellRing className="h-3.5 w-3.5" /> Chamou garçom</span>
                        <span>Atender</span>
                      </button>
                    )}

                    {t.billRequestedAt && (
                      <button
                        type="button"
                        onClick={() => tableAction(t.number, { action: "DISMISS_BILL" })}
                        className="flex w-full items-center justify-between rounded-lg bg-[var(--accent-warning)] px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <span className="flex items-center gap-1"><Receipt className="h-3.5 w-3.5" /> Pediu a conta</span>
                        <span>OK</span>
                      </button>
                    )}

                    {order && (
                      <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs">
                        <div className="flex justify-between font-bold">
                          <span className="font-mono-num">{order.code}</span>
                          <span className="font-mono-num text-[var(--accent-primary)]">{formatBRL(order.total)}</span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Dividido ({splitPeople}p): <strong>{formatBRL(splitBillAmount(order.total, splitPeople))}</strong>/pessoa
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" onClick={() => openQr(t.number)} className="btn-secondary flex-1 py-1.5 text-xs">
                      <QrCode className="h-3.5 w-3.5" /> QR
                    </button>
                    {order && (
                      <button
                        type="button"
                        onClick={() => {
                          setTableFeedback(null);
                          setPayDiscount("0");
                          setPayMethod("PIX");
                          setTargetTableNum("");
                          setManageTarget({ tableName: t.name, tableNumber: t.number, order });
                        }}
                        className="btn-primary flex-1 py-1.5 text-xs"
                      >
                        Fechar / Transferir
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <form onSubmit={createTable} className="surface-card flex flex-wrap items-end gap-3 p-4">
            <label className="field-label w-24">Nº<input type="number" required value={newTable.number} onChange={(e) => setNewTable({ ...newTable, number: e.target.value })} className="input-field font-mono-num py-2" /></label>
            <label className="field-label flex-1 min-w-[140px]">Nome<input required value={newTable.name} onChange={(e) => setNewTable({ ...newTable, name: e.target.value })} className="input-field py-2 normal-case font-normal" /></label>
            <label className="field-label w-32">Área<select value={newTable.area} onChange={(e) => setNewTable({ ...newTable, area: e.target.value })} className="input-field py-2"><option value="SALAO">Salão</option><option value="VARANDA">Varanda</option><option value="BALCAO">Balcão</option></select></label>
            <label className="field-label w-24">Lugares<input type="number" required value={newTable.capacity} onChange={(e) => setNewTable({ ...newTable, capacity: e.target.value })} className="input-field font-mono-num py-2" /></label>
            <button type="submit" className="btn-primary h-10 px-4 text-xs"><Plus className="h-4 w-4" /> Adicionar Mesa</button>
          </form>
        </div>
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Cliente</th>
                <th>Data / Hora</th>
                <th>Pessoas</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono-num font-bold">{r.code}</td>
                  <td>
                    <p className="font-bold">{r.customerName}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{r.customerPhone}</p>
                  </td>
                  <td className="font-mono-num">{r.reservedFor}</td>
                  <td className="font-mono-num">{r.partySize}</td>
                  <td><span className="badge bg-[var(--bg-elevated)]">{r.status}</span></td>
                  <td>
                    <div className="flex gap-1.5">
                      {r.status === "PENDENTE" && (
                        <button type="button" onClick={() => updateResStatus(r.id, "CONFIRMADA")} className="btn-primary h-7 px-2 text-[11px]">Confirmar</button>
                      )}
                      {r.status === "CONFIRMADA" && (
                        <button type="button" onClick={() => updateResStatus(r.id, "SENTADA")} className="btn-secondary h-7 px-2 text-[11px]">Sentou</button>
                      )}
                      {r.status === "SENTADA" && (
                        <button type="button" onClick={() => updateResStatus(r.id, "CONCLUIDA")} className="btn-secondary h-7 px-2 text-[11px]">Concluir</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Printable Table QR Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setQrModal(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Display QR ${qrModal.tableName}`} className="surface-card animate-modal w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Display QR — {qrModal.tableName}</h3>
              <button type="button" onClick={() => setQrModal(null)} aria-label="Fechar" className="btn-secondary h-8 w-8 p-0"><X className="h-4 w-4" /></button>
            </div>
            <div id="print-qr-area" className="flex flex-col items-center rounded-2xl border-2 border-[var(--text-primary)] bg-white p-6 text-center text-[#1C1613]">
              <p className="font-display text-xl font-bold">{storeSettings.storeName}</p>
              <p className="mt-0.5 text-xs uppercase tracking-widest text-stone-500">Cardápio Digital</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrModal.dataUrl} alt={qrModal.tableName} className="my-4 h-52 w-52" />
              <p className="font-display text-2xl font-bold">{qrModal.tableName}</p>
              <p className="mt-1 text-xs text-stone-600">Aponte a câmera do celular para fazer seu pedido</p>
            </div>
            <div className="flex gap-2">
              <a
                href={(() => {
                  try {
                    const u = new URL(qrModal.url);
                    return `${u.pathname}${u.search}`;
                  } catch {
                    return qrModal.url;
                  }
                })()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary flex-1 py-2 text-xs"
              >
                Testar Link
              </a>
              <button type="button" onClick={() => window.print()} className="btn-primary flex-1 py-2 text-xs">
                <Printer className="h-4 w-4" /> Imprimir Placa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Checkout & Transfer Modal */}
      {manageTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setManageTarget(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Gerenciar ${manageTarget.tableName}`} className="surface-card animate-modal w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">{manageTarget.tableName}</h3>
                <p className="font-mono-num text-xs text-[var(--text-muted)]">
                  Comanda {manageTarget.order.code} · {formatBRL(manageTarget.order.total)}
                </p>
              </div>
              <button type="button" onClick={() => setManageTarget(null)} aria-label="Fechar" className="btn-secondary h-8 w-8 p-0"><X className="h-4 w-4" /></button>
            </div>

            {tableFeedback && (
              <p className="rounded-lg bg-[var(--accent-danger-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-danger)]">
                {tableFeedback}
              </p>
            )}

            <div className="space-y-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Fechar Conta</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="field-label">
                  Pagamento
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)} className="input-field py-2 text-xs">
                    <option value="PIX">PIX</option>
                    <option value="CREDITO">Crédito</option>
                    <option value="DEBITO">Débito</option>
                    <option value="VALE_REFEICAO">VR</option>
                    <option value="DINHEIRO">Dinheiro</option>
                  </select>
                </label>
                <label className="field-label">
                  Desconto (R$)
                  <input type="number" step="0.5" min="0" value={payDiscount} onChange={(e) => setPayDiscount(e.target.value)} className="input-field font-mono-num py-2 text-xs" />
                </label>
              </div>
              <button type="button" onClick={closeTableBill} className="btn-primary h-10 w-full text-xs">
                Confirmar Recebimento &amp; Liberar Mesa
              </button>
            </div>

            <div className="space-y-2.5 border-t border-[var(--border-warm)] pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Transferir p/ Mesa Livre</p>
              <div className="flex gap-2">
                <select value={targetTableNum} onChange={(e) => setTargetTableNum(e.target.value)} className="input-field flex-1 py-2 text-xs">
                  <option value="">Selecione mesa livre...</option>
                  {tables
                    .filter((tbl) => tbl.number !== manageTarget.tableNumber && (!tbl.activeOrders || tbl.activeOrders.length === 0))
                    .map((tbl) => (
                      <option key={tbl.id} value={tbl.number}>{tbl.name} ({tbl.area})</option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!targetTableNum}
                  onClick={transferTableOrder}
                  className="btn-secondary shrink-0 px-3 text-xs"
                >
                  Transferir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ReceiptPrintModal
        order={receiptOrder}
        storeName={storeSettings.storeName}
        storeAddress={storeSettings.address}
        storePhone={storeSettings.phone}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
