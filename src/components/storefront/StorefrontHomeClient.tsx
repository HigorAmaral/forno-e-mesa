"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
} from "lucide-react";
import { formatBRL } from "@/lib/domain";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { useCart } from "./CartContext";
import { StorefrontShell } from "./StorefrontShell";
import { ProductCustomizerModal } from "./ProductCustomizerModal";
import { CartCheckoutDrawer } from "./CartCheckoutDrawer";
import type {
  CustomerProfileDto,
  ProductDto,
  StorefrontPublicPayload,
} from "@/lib/types";

const QUICK_FILTERS = ["Todos", "Mais vendido", "Promoção", "Vegetariano", "Sem glúten"];

export function StorefrontHomeClient({
  initialData,
  loggedCustomer,
}: {
  initialData: StorefrontPublicPayload;
  loggedCustomer: CustomerProfileDto | null;
}) {
  const {
    mode,
    setMode,
    selectedZoneId,
    setSelectedZoneId,
    addItem,
    setBagOpen,
  } = useCart();

  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<number | "ALL">("ALL");
  const [quickTag, setQuickTag] = useState("Todos");
  const [customizingProduct, setCustomizingProduct] = useState<ProductDto | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<{ code: string; trackingUrl: string } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem("fm_last_order");
        if (!raw) return;
        const parsed = JSON.parse(raw) as { code?: string; trackingUrl?: string };
        if (parsed.code && parsed.trackingUrl && parsed.trackingUrl.startsWith("/")) {
          setLastOrder({ code: parsed.code, trackingUrl: parsed.trackingUrl });
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const { storeSettings, openStatus, categories, zones, coupons, averageRating, reviewsCount, recentReviews } =
    initialData;

  const currentZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) ?? zones[0] ?? null,
    [zones, selectedZoneId],
  );

  const allProducts = useMemo(
    () =>
      categories.flatMap((c) =>
        (c.products ?? []).map((p) => ({ ...p, category: c })),
      ),
    [categories],
  );

  const crossSellProducts = useMemo(
    () =>
      allProducts
        .filter((p) => p.category?.sector === "BEBIDAS" || p.category?.sector === "CONFEITARIA")
        .slice(0, 4),
    [allProducts],
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((c) => activeCategory === "ALL" || c.id === activeCategory)
      .map((c) => {
        const products = (c.products ?? [])
          .filter((p) => {
            if (quickTag !== "Todos" && !p.tags.includes(quickTag)) return false;
            if (!q) return true;
            return (
              p.name.toLowerCase().includes(q) ||
              p.description.toLowerCase().includes(q) ||
              c.name.toLowerCase().includes(q)
            );
          })
          .map((p) => ({ ...p, category: c }));
        return { ...c, products };
      })
      .filter((c) => c.products.length > 0);
  }, [categories, activeCategory, quickTag, search]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  }

  function handleQuickAdd(product: ProductDto) {
    const hasRequiredMods = (product.modifierGroups ?? []).some((g) => g.required);
    if (hasRequiredMods || (product.modifierGroups?.length ?? 0) > 0) {
      setCustomizingProduct(product);
      return;
    }
    addItem({ product, qty: 1 });
    showToast(`${product.name} adicionado à sacola`);
  }

  return (
    <StorefrontShell storeSettings={storeSettings} isOpen={openStatus.isOpen}>
      {/* Editorial Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--border-warm)] bg-[var(--bg-shell)] shadow-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={storeSettings.bannerUrl || "/images/hero/forno-mesa-hero.jpg"}
            alt={storeSettings.storeName}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#16100D]/92 via-[#16100D]/72 to-[#16100D]/28" />
          <div className="relative z-10 flex min-h-[268px] flex-col justify-end p-5 text-white sm:min-h-[288px] sm:justify-center sm:p-10">
            <div className="max-w-xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-bold backdrop-blur-xs">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {averageRating.toFixed(1)} ({reviewsCount})
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-semibold backdrop-blur-xs">
                  <Clock className="h-3.5 w-3.5" />
                  {storeSettings.defaultPrepMinutes}–{(currentZone?.etaMinutes ?? 30) + storeSettings.defaultPrepMinutes} min
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-semibold backdrop-blur-xs">
                  {storeSettings.openingHoursText}
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold leading-tight sm:text-5xl">
                {storeSettings.storeName}
              </h1>
              <p className="text-sm text-stone-200 sm:text-base">{storeSettings.slogan}</p>

              {/* Mode + Neighborhood bar */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <div className="inline-flex rounded-xl bg-white/15 p-1 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setMode("DELIVERY")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      mode === "DELIVERY" ? "bg-white text-[#1C1613]" : "text-white/90 hover:bg-white/10"
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("RETIRADA")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      mode === "RETIRADA" ? "bg-white text-[#1C1613]" : "text-white/90 hover:bg-white/10"
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" />
                    Retirada
                  </button>
                </div>

                {mode === "DELIVERY" && zones.length > 0 && (
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                    <MapPin className="h-3.5 w-3.5 text-amber-300" />
                    <select
                      aria-label="Selecionar bairro de entrega"
                      value={currentZone?.id ?? ""}
                      onChange={(e) => setSelectedZoneId(Number(e.target.value))}
                      className="bg-transparent text-xs font-bold text-white outline-none"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id} className="text-stone-900">
                          {z.name} · {formatBRL(z.fee)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Recent Order Banner */}
        {lastOrder && (
          <Link
            href={lastOrder.trackingUrl}
            className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary-soft)] px-4 py-3 text-xs font-bold text-[var(--accent-primary)] transition hover:brightness-95"
          >
            <span>Acompanhar seu pedido recente <span className="font-mono-num">{lastOrder.code}</span></span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        )}

        {/* Store Paused Banner */}
        {!openStatus.isOpen && (
          <div className="mt-4 rounded-2xl border border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--accent-danger)]">
            {openStatus.message}
          </div>
        )}

        {/* Active Coupons strip */}
        {coupons.length > 0 && (
          <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--text-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--brand-gold)]" />
              Cupons ativos:
            </span>
            {coupons.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(c.code);
                  showToast(`Cupom ${c.code} copiado!`);
                  setBagOpen(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-[var(--brand-gold)] bg-[var(--brand-gold-soft)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
              >
                <Tag className="h-3.5 w-3.5 text-[var(--brand-gold)]" />
                <span className="font-mono-num">{c.code}</span>
                <span className="font-normal text-[var(--text-secondary)]">· {c.label}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Sticky Search & Category Tabs */}
      <div className="sticky top-16 z-20 mt-6 border-y border-[var(--border-warm)] bg-[var(--bg-canvas)]/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar pão levain, cappuccino, risoto, bolo..."
                className="input-field py-2 pl-9"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_FILTERS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQuickTag(tag)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    quickTag === tag
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                      : "border border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCategory("ALL")}
              className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                activeCategory === "ALL"
                  ? "bg-[var(--accent-primary)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              Tudo ({allProducts.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  activeCategory === cat.id
                    ? "bg-[var(--accent-primary)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Catalog Grid */}
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
        {filteredCategories.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <p className="font-display text-lg font-bold">Nenhum item encontrado</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Tente limpar a busca ou escolher outra categoria.
            </p>
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <section key={cat.id} className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  {cat.name}
                </h2>
                {cat.description && (
                  <p className="text-sm text-[var(--text-secondary)]">{cat.description}</p>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {(cat.products ?? []).map((product) => {
                  const hasMods = (product.modifierGroups?.length ?? 0) > 0;
                  const hasDiscount =
                    product.compareAtPrice !== null && product.compareAtPrice > product.price;

                  return (
                    <article
                      key={product.id}
                      onClick={() => setCustomizingProduct(product)}
                      className="surface-card-interactive group flex cursor-pointer gap-4 p-3.5"
                    >
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-[15px] font-bold leading-snug text-[var(--text-primary)]">
                              {product.name}
                            </h3>
                            {hasDiscount && (
                              <span className="badge bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                                Oferta
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                            {product.description}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div>
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono-num text-base font-bold text-[var(--accent-primary)]">
                                {formatBRL(product.price)}
                              </span>
                              {hasDiscount && product.compareAtPrice && (
                                <span className="font-mono-num text-xs text-[var(--text-muted)] line-through">
                                  {formatBRL(product.compareAtPrice)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {hasMods ? "Personalizável · " : ""}~{product.prepTimeMinutes} min
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickAdd(product);
                            }}
                            aria-label={`Adicionar ${product.name}`}
                            className="btn-primary h-9 w-9 shrink-0 rounded-full p-0"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <ProductPhoto
                        src={product.imageUrl}
                        alt={product.name}
                        sector={cat.sector}
                        className="h-28 w-32 shrink-0 sm:h-32 sm:w-36"
                      />
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}

        {/* Recent verified reviews */}
        {recentReviews.length > 0 && (
          <section className="space-y-4 pt-4">
            <h2 className="font-display text-2xl font-bold">Quem pediu, recomenda</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {recentReviews.slice(0, 3).map((r) => (
                <article key={r.id} className="surface-card space-y-2 p-4">
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <p className="text-sm text-[var(--text-primary)]">
                    “{r.comment || "Pedido excelente e entrega rápida!"}”
                  </p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    {r.customerName ?? "Cliente verificado"}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>

      <ProductCustomizerModal
        key={customizingProduct?.id ?? "none"}
        product={customizingProduct}
        onClose={() => setCustomizingProduct(null)}
        onConfirm={({ product, qty, notes, selectedModifiers }) => {
          addItem({ product, qty, notes, selectedModifiers });
          showToast(`${product.name} adicionado à sacola`);
        }}
      />

      <CartCheckoutDrawer
        storeSettings={storeSettings}
        zones={zones}
        coupons={coupons}
        crossSellProducts={crossSellProducts}
        loggedCustomer={loggedCustomer}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--text-primary)] px-4 py-2 text-xs font-bold text-[var(--bg-surface)] shadow-xl md:bottom-6"
        >
          {toast}
        </div>
      )}
    </StorefrontShell>
  );
}
