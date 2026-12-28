"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Clock, Minus, Plus, X } from "lucide-react";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { formatBRL, roundMoney } from "@/lib/domain";
import type { ProductDto, SelectedModifierSnapshot } from "@/lib/types";

export function ProductCustomizerModal({
  product,
  onClose,
  onConfirm,
}: {
  product: ProductDto | null;
  onClose: () => void;
  onConfirm: (params: {
    product: ProductDto;
    qty: number;
    notes: string;
    selectedModifiers: SelectedModifierSnapshot[];
  }) => void;
}) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const [selectedByGroup, setSelectedByGroup] = useState<Record<number, number[]>>({});

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  const groups = useMemo(() => product?.modifierGroups ?? [], [product]);

  function toggleOption(groupId: number, optionId: number, maxSelect: number) {
    setSelectedByGroup((prev) => {
      const current = prev[groupId] ?? [];
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (maxSelect === 1) {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.length >= maxSelect) {
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  }

  const validation = useMemo(() => {
    const missingGroups: string[] = [];
    const chosenSnapshots: SelectedModifierSnapshot[] = [];
    let modTotal = 0;

    for (const g of groups) {
      const chosenIds = selectedByGroup[g.id] ?? [];
      const minNeeded = g.required ? Math.max(1, g.minSelect) : g.minSelect;
      if (chosenIds.length < minNeeded) {
        missingGroups.push(g.name);
      }
      for (const opt of g.options) {
        if (chosenIds.includes(opt.id)) {
          modTotal += opt.priceDelta;
          chosenSnapshots.push({
            groupId: g.id,
            groupName: g.name,
            optionId: opt.id,
            optionName: opt.name,
            priceDelta: opt.priceDelta,
          });
        }
      }
    }

    return {
      isValid: missingGroups.length === 0,
      missingGroups,
      chosenSnapshots,
      modTotal: roundMoney(modTotal),
    };
  }, [groups, selectedByGroup]);

  if (!product) return null;

  const isKg = product.unit === "KG";
  const step = isKg ? 0.25 : 1;
  const lineTotal = roundMoney((product.price + validation.modTotal) * qty);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      onClick={onClose}
    >
      <div
        className="surface-card animate-modal flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-xl rounded-b-none sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header image */}
        <div className="relative">
          <ProductPhoto
            src={product.imageUrl}
            alt={product.name}
            sector={product.category?.sector}
            className="h-52 w-full rounded-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar produto"
            className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                {product.name}
              </h2>
              <div className="text-right shrink-0">
                {product.compareAtPrice && product.compareAtPrice > product.price && (
                  <p className="font-mono-num text-xs text-[var(--text-muted)] line-through">
                    {formatBRL(product.compareAtPrice)}
                  </p>
                )}
                <p className={`font-mono-num text-lg font-bold ${product.compareAtPrice && product.compareAtPrice > product.price ? "text-[var(--accent-success)]" : "text-[var(--text-primary)]"}`}>
                  {formatBRL(product.price)}
                </p>
              </div>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">{product.description}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />~{product.prepTimeMinutes} min
              </span>
              {product.tags.map((tag) => (
                <span
                  key={tag}
                  className="badge bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Modifier groups */}
          {groups.map((g) => {
            const chosenIds = selectedByGroup[g.id] ?? [];
            const minNeeded = g.required ? Math.max(1, g.minSelect) : g.minSelect;
            const satisfied = chosenIds.length >= minNeeded;

            return (
              <section key={g.id} className="overflow-hidden rounded-lg border border-[var(--border-warm)]">
                <div className="flex items-center justify-between bg-[var(--bg-elevated)] px-4 py-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{g.name}</h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {g.maxSelect === 1
                        ? "Escolha 1 opção"
                        : `Escolha até ${g.maxSelect} opções`}
                      {g.description ? ` · ${g.description}` : ""}
                    </p>
                  </div>
                  <span
                    className={`badge uppercase tracking-wide ${
                      g.required
                        ? satisfied
                          ? "bg-[var(--accent-success)] text-white"
                          : "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                        : "bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-warm)]"
                    }`}
                  >
                    {g.required ? (satisfied ? "OK" : "Obrigatório") : "Opcional"}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-warm)] bg-[var(--bg-surface)]">
                  {g.options.map((opt) => {
                    const checked = chosenIds.includes(opt.id);
                    const disabled = !checked && g.maxSelect > 1 && chosenIds.length >= g.maxSelect;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleOption(g.id, opt.id, g.maxSelect)}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          disabled ? "opacity-45" : "hover:bg-[var(--bg-elevated)]/60"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {opt.name}
                          </p>
                          {opt.priceDelta > 0 && (
                            <p className="font-mono-num text-xs font-medium text-[var(--text-secondary)]">
                              + {formatBRL(opt.priceDelta)}
                            </p>
                          )}
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center border transition-colors ${
                            g.maxSelect === 1 ? "rounded-full" : "rounded"
                          } ${
                            checked
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                              : "border-[var(--border-strong)] bg-transparent"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Notes */}
          <label className="field-label">
            Alguma observação?
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={200}
              placeholder="Ex.: tirar cebola, sem açúcar, bem torrado..."
              className="input-field normal-case tracking-normal font-normal"
            />
          </label>
        </div>

        {/* Sticky footer */}
        <div className="border-t border-[var(--border-warm)] bg-[var(--bg-surface)] p-4">
          {!validation.isValid && (
            <p className="mb-2 text-center text-xs font-semibold text-[var(--accent-primary)]">
              Selecione as opções obrigatórias: {validation.missingGroups.join(", ")}
            </p>
          )}
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-1">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                onClick={() => setQty((q) => Math.max(step, roundMoney(q - step)))}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--bg-surface)]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="font-mono-num min-w-[2.5rem] text-center text-sm font-bold">
                {isKg ? `${qty.toFixed(2)}` : qty}
              </span>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                onClick={() => setQty((q) => roundMoney(q + step))}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--bg-surface)]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!validation.isValid}
              onClick={() => {
                onConfirm({
                  product,
                  qty,
                  notes,
                  selectedModifiers: validation.chosenSnapshots,
                });
                onClose();
              }}
              className="btn-primary h-11 flex-1 px-4 text-sm"
            >
              Adicionar · <span className="font-mono-num">{formatBRL(lineTotal)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
