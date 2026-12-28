"use client";

import { useState } from "react";
import { ClipboardList, Plus, Sliders, Trash2, Upload, X } from "lucide-react";
import { calculateMarginPercentage, calculateProductRecipeCost, formatBRL } from "@/lib/domain";
import { compressImageFileToDataUrl, ProductPhoto } from "@/components/ui/ProductPhoto";
import type { CategoryDto, IngredientDto, ProductDto } from "@/lib/types";

export function MenuEditorClient({
  initialCategories,
  initialProducts,
  ingredients,
}: {
  initialCategories: CategoryDto[];
  initialProducts: ProductDto[];
  ingredients: IngredientDto[];
}) {
  const [categories, setCategories] = useState<CategoryDto[]>(initialCategories);
  const [products, setProducts] = useState<ProductDto[]>(initialProducts);
  const [toast, setToast] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catSector, setCatSector] = useState("PADARIA");

  const [newProd, setNewProd] = useState({
    name: "",
    description: "",
    price: "20",
    unit: "UN",
    prepStation: "COZINHA",
    prepTimeMinutes: "10",
    categoryId: String(initialCategories[0]?.id ?? ""),
    imageUrl: "",
  });

  const [modTarget, setModTarget] = useState<ProductDto | null>(null);
  const [modGroupsDraft, setModGroupsDraft] = useState<
    Array<{ name: string; required: boolean; minSelect: number; maxSelect: number; options: Array<{ name: string; priceDelta: number; isAvailable: boolean }> }>
  >([]);

  const [recipeTarget, setRecipeTarget] = useState<ProductDto | null>(null);
  const [recipeDraft, setRecipeDraft] = useState<Array<{ ingredientId: number; qtyRequired: number }>>([]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  async function refresh() {
    const res = await fetch("/api/admin/menu/products", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setCategories(json.categories ?? []);
      setProducts(json.products ?? []);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/menu/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: catName, sector: catSector }),
    });
    if (res.ok) {
      setCatName("");
      flash("Categoria criada!");
      await refresh();
    }
  }

  async function handleImagePick(file: File | undefined) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const up = await fetch("/api/admin/uploads", { method: "POST", body: fd });
      if (up.ok) {
        const j = (await up.json()) as { url?: string };
        if (j.url) {
          setNewProd((p) => ({ ...p, imageUrl: j.url! }));
          flash("Foto enviada para o storage externo.");
          return;
        }
      }
      const dataUrl = await compressImageFileToDataUrl(file);
      setNewProd((p) => ({ ...p, imageUrl: dataUrl }));
      flash("Foto comprimida e pronta para salvar.");
    } catch (err) {
      flash(err instanceof Error ? err.message : "Erro ao processar foto.");
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/menu/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newProd.name,
        description: newProd.description,
        price: Number(newProd.price) || 1,
        unit: newProd.unit,
        prepStation: newProd.prepStation,
        prepTimeMinutes: Number(newProd.prepTimeMinutes) || 8,
        categoryId: Number(newProd.categoryId),
        imageUrl: newProd.imageUrl || null,
      }),
    });
    if (res.ok) {
      setNewProd({ ...newProd, name: "", description: "", price: "20", imageUrl: "" });
      flash("Produto cadastrado no cardápio!");
      await refresh();
    }
  }

  async function toggleAvailability(p: ProductDto) {
    await fetch("/api/admin/menu/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id, isAvailable: !p.isAvailable }),
    });
    await refresh();
  }

  function openModifiers(p: ProductDto) {
    setModTarget(p);
    setModGroupsDraft(
      (p.modifierGroups ?? []).map((g) => ({
        name: g.name,
        required: g.required,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        options: g.options.map((o) => ({
          name: o.name,
          priceDelta: o.priceDelta,
          isAvailable: o.isAvailable,
        })),
      })),
    );
  }

  async function saveModifiers() {
    if (!modTarget) return;
    const res = await fetch("/api/admin/menu/modifiers", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: modTarget.id,
        groups: modGroupsDraft.map((g, gi) => ({
          ...g,
          sortOrder: gi,
          options: g.options.map((o, oi) => ({ ...o, sortOrder: oi })),
        })),
      }),
    });
    if (res.ok) {
      setModTarget(null);
      flash("Complementos e adicionais atualizados!");
      await refresh();
    }
  }

  function openRecipe(p: ProductDto) {
    setRecipeTarget(p);
    setRecipeDraft(
      (p.recipeItems ?? []).map((r) => ({
        ingredientId: r.ingredientId,
        qtyRequired: r.qtyRequired,
      })),
    );
  }

  async function saveRecipe() {
    if (!recipeTarget) return;
    const validItems = recipeDraft.filter((r) => r.ingredientId > 0 && r.qtyRequired > 0);
    const res = await fetch("/api/admin/menu/recipes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: recipeTarget.id, items: validItems }),
    });
    if (res.ok) {
      setRecipeTarget(null);
      flash("Ficha técnica salva com sucesso!");
      await refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Cardápio, Fotos &amp; Adicionais</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Gerencie categorias, produtos, disponibilidade em 1 clique, grupos de complementos e margem por ficha técnica.
        </p>
      </div>

      {toast && (
        <div className="rounded-xl bg-[var(--accent-success-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent-success)]">
          {toast}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="surface-card overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Preço</th>
                  <th>CMV / Margem</th>
                  <th>Adicionais</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const cost = calculateProductRecipeCost(
                    (p.recipeItems ?? []).map((r) => ({
                      qtyRequired: r.qtyRequired,
                      costPerUnit: r.ingredient?.costPerUnit ?? 0,
                    })),
                  );
                  const margin = calculateMarginPercentage(p.price, cost);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <ProductPhoto src={p.imageUrl} alt={p.name} sector={p.category?.sector} className="h-12 w-14" />
                          <div>
                            <p className="font-bold">{p.name}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {p.sku} · {p.category?.name}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="font-mono-num font-bold text-[var(--accent-primary)]">{formatBRL(p.price)}</td>
                      <td className="font-mono-num text-xs">
                        {cost > 0 ? (
                          <span>{formatBRL(cost)} · <strong>{margin.toFixed(0)}%</strong></span>
                        ) : (
                          <span className="text-[var(--text-muted)]">Sem ficha</span>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => openModifiers(p)} className="btn-secondary h-8 px-2.5 text-xs">
                            <Sliders className="h-3 w-3" />
                            {(p.modifierGroups ?? []).length} grupo(s)
                          </button>
                          <button type="button" onClick={() => openRecipe(p)} className="btn-secondary h-8 px-2.5 text-xs">
                            <ClipboardList className="h-3 w-3" />
                            Ficha ({(p.recipeItems ?? []).length})
                          </button>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleAvailability(p)}
                          className={`badge ${
                            p.isAvailable
                              ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                              : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                          }`}
                        >
                          {p.isAvailable ? "Ativo" : "Pausado"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <form onSubmit={handleAddProduct} className="surface-card space-y-3 p-5">
            <h2 className="font-display text-lg font-bold">Novo Produto</h2>
            <label className="field-label">Nome<input required value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label">Descrição<textarea required rows={2} value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} className="input-field normal-case font-normal" /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="field-label">Preço (R$)<input type="number" step="0.1" required value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} className="input-field font-mono-num" /></label>
              <label className="field-label">Categoria<select value={newProd.categoryId} onChange={(e) => setNewProd({ ...newProd, categoryId: e.target.value })} className="input-field">{categories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}</select></label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="field-label">Unidade<select value={newProd.unit} onChange={(e) => setNewProd({ ...newProd, unit: e.target.value })} className="input-field"><option value="UN">UN</option><option value="PORCAO">Porção</option><option value="FATIA">Fatia</option><option value="KG">KG</option><option value="COMBO">Combo</option></select></label>
              <label className="field-label">Praça<select value={newProd.prepStation} onChange={(e) => setNewProd({ ...newProd, prepStation: e.target.value })} className="input-field"><option value="COZINHA">Cozinha</option><option value="FORNO">Forno</option><option value="CONFEITARIA">Confeitaria</option><option value="BAR">Bar</option><option value="BALCAO">Balcão</option></select></label>
            </div>
            <label className="btn-secondary h-9 w-full cursor-pointer text-xs">
              <Upload className="h-3.5 w-3.5" />
              {newProd.imageUrl ? "Foto anexada ✓" : "Enviar foto do produto"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImagePick(e.target.files?.[0])} />
            </label>
            <button type="submit" className="btn-primary h-10 w-full text-xs"><Plus className="h-4 w-4" /> Cadastrar Produto</button>
          </form>

          <form onSubmit={handleAddCategory} className="surface-card space-y-3 p-5">
            <h2 className="font-display text-lg font-bold">Nova Categoria</h2>
            <input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Ex.: Pães Especiais" className="input-field" />
            <select value={catSector} onChange={(e) => setCatSector(e.target.value)} className="input-field">
              <option value="PADARIA">Padaria</option>
              <option value="CONFEITARIA">Confeitaria</option>
              <option value="RESTAURANTE">Restaurante</option>
              <option value="BEBIDAS">Bebidas</option>
              <option value="COMBOS">Combos</option>
            </select>
            <button type="submit" className="btn-secondary h-9 w-full text-xs"><Plus className="h-3.5 w-3.5" /> Adicionar Categoria</button>
          </form>
        </div>
      </div>

      {/* Modifier Editor Modal */}
      {modTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setModTarget(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Complementos e Adicionais — ${modTarget.name}`} className="surface-card animate-modal max-h-[88vh] w-full max-w-xl space-y-4 overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Complementos &amp; Adicionais</h3>
                <p className="text-xs text-[var(--text-muted)]">{modTarget.name}</p>
              </div>
              <button type="button" onClick={() => setModTarget(null)} aria-label="Fechar" className="btn-secondary h-8 w-8 p-0"><X className="h-4 w-4" /></button>
            </div>

            {modGroupsDraft.map((g, gi) => (
              <div key={gi} className="space-y-2 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-3 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    value={g.name}
                    onChange={(e) => {
                      const next = [...modGroupsDraft];
                      next[gi] = { ...g, name: e.target.value };
                      setModGroupsDraft(next);
                    }}
                    placeholder="Nome do grupo (ex.: Escolha o leite)"
                    className="input-field py-1.5 text-xs"
                  />
                  <label className="flex shrink-0 items-center gap-1 font-bold">
                    <input
                      type="checkbox"
                      checked={g.required}
                      onChange={(e) => {
                        const next = [...modGroupsDraft];
                        next[gi] = { ...g, required: e.target.checked, minSelect: e.target.checked ? 1 : 0 };
                        setModGroupsDraft(next);
                      }}
                    />
                    Obrig.
                  </label>
                  <button
                    type="button"
                    onClick={() => setModGroupsDraft(modGroupsDraft.filter((_, idx) => idx !== gi))}
                    className="text-[var(--accent-danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {g.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2 pl-2">
                    <input
                      value={opt.name}
                      onChange={(e) => {
                        const next = [...modGroupsDraft];
                        next[gi].options[oi] = { ...opt, name: e.target.value };
                        setModGroupsDraft(next);
                      }}
                      placeholder="Opção"
                      className="input-field py-1 text-xs"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={opt.priceDelta}
                      onChange={(e) => {
                        const next = [...modGroupsDraft];
                        next[gi].options[oi] = { ...opt, priceDelta: Number(e.target.value) || 0 };
                        setModGroupsDraft(next);
                      }}
                      placeholder="+R$"
                      className="input-field font-mono-num w-24 py-1 text-xs"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const next = [...modGroupsDraft];
                    next[gi].options.push({ name: "Nova opção", priceDelta: 0, isAvailable: true });
                    setModGroupsDraft(next);
                  }}
                  className="text-[11px] font-bold text-[var(--accent-primary)] hover:underline"
                >
                  + Adicionar opção
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setModGroupsDraft([
                  ...modGroupsDraft,
                  { name: "Adicionais", required: false, minSelect: 0, maxSelect: 2, options: [{ name: "Extra", priceDelta: 4, isAvailable: true }] },
                ])
              }
              className="btn-secondary w-full py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Novo Grupo de Complementos
            </button>

            <div className="flex gap-2">
              <button type="button" onClick={() => setModTarget(null)} className="btn-secondary flex-1 py-2 text-xs">Cancelar</button>
              <button type="button" onClick={saveModifiers} className="btn-primary flex-1 py-2 text-xs">Salvar Complementos</button>
            </div>
          </div>
        </div>
      )}

      {/* Recipe / Technical Sheet Editor Modal */}
      {recipeTarget && (() => {
        const draftCost = calculateProductRecipeCost(
          recipeDraft.map((r) => {
            const ing = ingredients.find((i) => i.id === r.ingredientId);
            return { qtyRequired: r.qtyRequired, costPerUnit: ing?.costPerUnit ?? 0 };
          }),
        );
        const draftMargin = calculateMarginPercentage(recipeTarget.price, draftCost);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setRecipeTarget(null)}>
            <div role="dialog" aria-modal="true" aria-label={`Ficha Técnica e CMV — ${recipeTarget.name}`} className="surface-card animate-modal max-h-[88vh] w-full max-w-lg space-y-4 overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold">Ficha Técnica &amp; CMV</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {recipeTarget.name} · Venda {formatBRL(recipeTarget.price)}
                  </p>
                </div>
                <button type="button" onClick={() => setRecipeTarget(null)} aria-label="Fechar" className="btn-secondary h-8 w-8 p-0"><X className="h-4 w-4" /></button>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
                <div>
                  <p className="text-[var(--text-muted)]">CMV Calculado</p>
                  <p className="font-mono-num text-base font-bold text-[var(--accent-warning)]">{formatBRL(draftCost)}</p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Margem Bruta</p>
                  <p className="font-mono-num text-base font-bold text-[var(--accent-success)]">{draftMargin.toFixed(1)}%</p>
                </div>
              </div>

              <div className="space-y-2">
                {recipeDraft.map((row, idx) => {
                  const ing = ingredients.find((i) => i.id === row.ingredientId);
                  return (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <select
                        value={row.ingredientId}
                        onChange={(e) => {
                          const next = [...recipeDraft];
                          next[idx] = { ...row, ingredientId: Number(e.target.value) };
                          setRecipeDraft(next);
                        }}
                        className="input-field flex-1 py-1.5 text-xs"
                      >
                        {ingredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} ({formatBRL(i.costPerUnit)}/{i.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={row.qtyRequired}
                        onChange={(e) => {
                          const next = [...recipeDraft];
                          next[idx] = { ...row, qtyRequired: Number(e.target.value) || 0 };
                          setRecipeDraft(next);
                        }}
                        className="input-field font-mono-num w-24 py-1.5 text-xs"
                      />
                      <span className="w-8 text-[10px] font-bold text-[var(--text-muted)]">{ing?.unit ?? ""}</span>
                      <button
                        type="button"
                        onClick={() => setRecipeDraft(recipeDraft.filter((_, i) => i !== idx))}
                        className="text-[var(--accent-danger)]"
                        aria-label="Remover insumo"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
                {recipeDraft.length === 0 && (
                  <p className="py-3 text-center text-xs text-[var(--text-muted)]">Nenhum insumo vinculado ainda.</p>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setRecipeDraft([
                    ...recipeDraft,
                    { ingredientId: ingredients[0]?.id ?? 0, qtyRequired: 0.1 },
                  ])
                }
                disabled={ingredients.length === 0}
                className="btn-secondary w-full py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar Insumo à Receita
              </button>

              <div className="flex gap-2">
                <button type="button" onClick={() => setRecipeTarget(null)} className="btn-secondary flex-1 py-2 text-xs">Cancelar</button>
                <button type="button" onClick={saveRecipe} className="btn-primary flex-1 py-2 text-xs">Salvar Ficha Técnica</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
