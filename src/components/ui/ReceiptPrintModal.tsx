"use client";

import { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import { channelLabel, formatBRL, paymentMethodLabel, PREP_STATION_LABELS } from "@/lib/domain";
import type { OrderDto } from "@/lib/types";

export function ReceiptPrintModal({
  order,
  storeName = "Forno & Mesa",
  storeAddress = "Rua das Flores, 240 — Centro",
  storePhone = "(11) 99999-0000",
  printBridgeUrl,
  onClose,
}: {
  order: OrderDto | null;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  printBridgeUrl?: string | null;
  onClose: () => void;
}) {
  const [ticketMode, setTicketMode] = useState<"CLIENTE" | "COZINHA">("CLIENTE");
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null);

  async function handlePrintBridge() {
    if (!order || !printBridgeUrl?.trim()) {
      window.print();
      return;
    }
    setBridgeMsg(null);
    try {
      const res = await fetch(printBridgeUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: ticketMode, storeName, storeAddress, storePhone, order }),
      });
      if (res.ok) {
        setBridgeMsg("Enviado para a impressora térmica!");
        return;
      }
    } catch {
      // Fallback para impressão do navegador
    }
    setBridgeMsg("Ponte térmica indisponível — abrindo impressão do navegador.");
    window.print();
  }

  useEffect(() => {
    if (!order) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, onClose]);

  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="surface-card animate-modal max-h-[92vh] w-full max-w-md overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold">Cupom Térmico 80mm</h3>
            <p className="text-xs text-[var(--text-muted)]">Pedido {order.code}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary h-9 w-9 p-0"
            aria-label="Fechar cupom"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex gap-2 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-1">
          <button
            type="button"
            onClick={() => setTicketMode("CLIENTE")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
              ticketMode === "CLIENTE"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Via Cliente / Entrega
          </button>
          <button
            type="button"
            onClick={() => setTicketMode("COZINHA")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
              ticketMode === "COZINHA"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Via Cozinha / Produção
          </button>
        </div>

        <div
          id="print-receipt-area"
          className="font-mono-num mx-auto max-w-[302px] rounded-lg border border-dashed border-stone-400 bg-[#FFFDF9] p-4 text-[11px] leading-snug text-stone-900"
        >
          <div className="border-b border-dashed border-stone-400 pb-2 text-center">
            <p className="text-sm font-bold uppercase tracking-wide">{storeName}</p>
            {ticketMode === "CLIENTE" ? (
              <>
                <p className="text-[10px] text-stone-600">{storeAddress}</p>
                <p className="text-[10px] text-stone-600">{storePhone}</p>
                <p className="mt-1 text-[10px] font-semibold">DOCUMENTO NÃO FISCAL</p>
                {order.code.startsWith("OFF-") && (
                  <p className="mt-1 inline-block rounded border border-dashed border-amber-700 bg-amber-50 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-900">
                    EMITIDO EM CONTINGÊNCIA OFFLINE · AGUARDANDO SYNC
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="mt-1 inline-block rounded border border-stone-900 px-2 py-0.5 text-[11px] font-bold">
                  COMANDA DE PRODUÇÃO
                </p>
                {order.code.startsWith("OFF-") && (
                  <p className="mt-1 text-[9px] font-bold uppercase text-amber-900">
                    CONTINGÊNCIA OFFLINE
                  </p>
                )}
              </>
            )}
          </div>

          <div className="my-2 space-y-0.5 border-b border-dashed border-stone-400 pb-2">
            <div className="flex justify-between">
              <span>Pedido:</span>
              <span className="text-sm font-bold">{order.code}</span>
            </div>
            <div className="flex justify-between">
              <span>Canal:</span>
              <span className="font-bold">
                {order.tableName ? `${order.tableName}` : channelLabel(order.channel)}
              </span>
            </div>
            {order.customerName && (
              <div className="flex justify-between">
                <span>Cliente:</span>
                <span>{order.customerName}</span>
              </div>
            )}
            {ticketMode === "CLIENTE" && order.customerPhone && (
              <div className="flex justify-between">
                <span>Telefone:</span>
                <span>{order.customerPhone}</span>
              </div>
            )}
            {order.scheduledFor && (
              <div className="flex justify-between font-bold">
                <span>Agendado:</span>
                <span>{order.scheduledFor}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Data:</span>
              <span>{new Date(order.createdAt).toLocaleString("pt-BR")}</span>
            </div>
          </div>

          {ticketMode === "CLIENTE" && order.deliveryAddress && (
            <div className="mb-2 border-b border-dashed border-stone-400 pb-2">
              <p className="font-bold uppercase text-[10px]">Endereço de Entrega</p>
              <p>
                {order.deliveryAddress}
                {order.deliveryNumber ? `, ${order.deliveryNumber}` : ""}
                {order.deliveryComplement ? ` - ${order.deliveryComplement}` : ""}
              </p>
              <p>
                {order.deliveryNeighborhood}
                {order.deliveryZipCode ? ` · CEP ${order.deliveryZipCode}` : ""}
              </p>
              {order.deliveryReference && <p>Ref: {order.deliveryReference}</p>}
              {order.courierName && <p className="mt-1 font-bold">Entregador: {order.courierName}</p>}
            </div>
          )}

          <div className="my-2 space-y-2 border-b border-dashed border-stone-400 pb-2">
            {order.items.map((item) => (
              <div key={item.id}>
                <div className="flex justify-between gap-2 font-bold">
                  <span>
                    {item.qty}x {item.productName}
                  </span>
                  {ticketMode === "CLIENTE" && <span>{formatBRL(item.totalPrice)}</span>}
                </div>
                {ticketMode === "COZINHA" && (
                  <p className="text-[10px] font-semibold uppercase text-stone-600">
                    [{PREP_STATION_LABELS[item.prepStation] ?? item.prepStation}]
                  </p>
                )}
                {item.modifiers.map((m) => (
                  <p key={`${item.id}-${m.optionId}`} className="pl-2 text-[10px]">
                    + {m.optionName}
                    {ticketMode === "CLIENTE" && m.priceDelta > 0
                      ? ` (${formatBRL(m.priceDelta)})`
                      : ""}
                  </p>
                ))}
                {item.notes && (
                  <p className="pl-2 text-[10px] font-semibold">OBS: {item.notes}</p>
                )}
              </div>
            ))}
          </div>

          {order.notes && (
            <div className="mb-2 border-b border-dashed border-stone-400 pb-2">
              <p className="font-bold">Obs. do pedido:</p>
              <p>{order.notes}</p>
            </div>
          )}

          {ticketMode === "CLIENTE" && (
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatBRL(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between">
                  <span>Desconto{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                  <span>-{formatBRL(order.discount)}</span>
                </div>
              )}
              {order.serviceFee > 0 && (
                <div className="flex justify-between">
                  <span>Taxa de serviço</span>
                  <span>{formatBRL(order.serviceFee)}</span>
                </div>
              )}
              {order.deliveryFee > 0 && (
                <div className="flex justify-between">
                  <span>Taxa de entrega</span>
                  <span>{formatBRL(order.deliveryFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-stone-400 pt-1 text-sm font-bold">
                <span>TOTAL</span>
                <span>{formatBRL(order.total)}</span>
              </div>
              <div className="pt-1 text-[10px]">
                <p>
                  Pagamento: <strong>{paymentMethodLabel(order.paymentMethod)}</strong> ({order.paymentStatus})
                </p>
                {order.changeFor && order.changeFor > 0 && (
                  <p>
                    Troco p/ {formatBRL(order.changeFor)} (Levar {formatBRL(Math.max(0, order.changeFor - order.total))})
                  </p>
                )}
              </div>
              <p className="pt-2 text-center text-[10px] text-stone-600">
                Obrigado pela preferência!
              </p>
            </div>
          )}
        </div>

        {bridgeMsg && (
          <p className="mt-3 rounded-lg bg-[var(--bg-elevated)] px-3 py-2 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
            {bridgeMsg}
          </p>
        )}

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1 py-2.5 text-xs">
            Fechar
          </button>
          <button
            type="button"
            onClick={() => void handlePrintBridge()}
            className="btn-primary flex-1 py-2.5 text-xs"
          >
            <Printer className="h-4 w-4" />
            {printBridgeUrl?.trim() ? "Imprimir (Térmica)" : "Imprimir 80mm"}
          </button>
        </div>
      </div>
    </div>
  );
}
