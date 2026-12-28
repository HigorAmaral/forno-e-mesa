"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  MapPin,
  Plus,
  Search,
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

  const { storeSettings, paymentGateway, openStatus, categories, zones, coupons, averageRating, reviewsCount, recentReviews, ovenNow } =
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

  const bestSellers = useMemo(() => {
    const tagged = allProducts.filter((p) => p.tags.includes("Mais vendido"));
    return (tagged.length >= 2 ? tagged : allProducts).slice(0, 4);
  }, [allProducts]);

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

  const showHighlights = activeCategory === "ALL" && quickTag === "Todos" && !search.trim();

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
      {/* Store Cover + Attached White Store Header Card (iFood / Cardápio Web pattern) */}
      <section className="mx-auto max-w-6xl sm:px-6 sm:pt-4">
        <div className="overflow-hidden border-b border-[var(--border-warm)] bg-[var(--bg-surface)] sm:rounded-xl sm:border sm:shadow-[var(--shadow-card)]">
          {/* Full-clarity cover photo */}
          <div className="relative h-36 w-full overflow-hidden bg-zinc-900 sm:h-52">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={storeSettings.bannerUrl || "/images/hero/forno-mesa-hero.jpg"}
              alt={storeSettings.storeName}
              className="h-full w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 to-transparent" />
          </div>

          {/* Solid Store Info Strip */}
          <div className="relative px-4 pb-4 pt-3 sm:px-6 sm:py-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5 sm:items-center">
                {/* Overlapping bakery crest */}
                <div className="-mt-9 h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 border-[var(--bg-surface)] bg-[#ca3225] shadow-sm sm:-mt-10 sm:h-16 sm:w-16">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={storeSettings.logoUrl || "/images/brand/logo-forno-e-mesa.png"}
                    alt={`Logo ${storeSettings.storeName}`}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-brand text-xl font-bold leading-tight text-[var(--text-primary)] sm:text-2xl">
                      {storeSettings.storeName}
                    </h1>
                    <span
                      className={`badge ${
                        openStatus.isOpen
                          ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                          : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                      }`}
                    >
                      {openStatus.isOpen ? "Aberto agora" : "Fechado"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)] sm:text-[13px]">
                    {storeSettings.slogan}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                    <span className="font-mono-num inline-flex items-center gap-1 font-semibold text-[var(--brand-gold)]">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {averageRating.toFixed(1).replace(".", ",")} ({reviewsCount})
                    </span>
                    <span className="font-mono-num inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {storeSettings.defaultPrepMinutes}–{(currentZone?.etaMinutes ?? 30) + storeSettings.defaultPrepMinutes} min
                    </span>
                    <span className="hidden sm:inline">{storeSettings.openingHoursText}</span>
                    <span className="hidden items-center gap-1 lg:inline-flex">
                      <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {storeSettings.address}
                    </span>
                  </div>
                </div>
              </div>

              {/* Delivery / Retirada & Zone Selector */}
              <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                <div className="inline-flex rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMode("DELIVERY")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mode === "DELIVERY"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Entrega
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("RETIRADA")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mode === "RETIRADA"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" />
                    Retirada
                  </button>
                </div>

                {mode === "DELIVERY" && zones.length > 0 && (
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-surface)] px-2.5 text-xs">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                    <select
                      aria-label="Selecionar bairro de entrega"
                      value={currentZone?.id ?? ""}
                      onChange={(e) => setSelectedZoneId(Number(e.target.value))}
                      className="bg-transparent text-xs font-semibold text-[var(--text-primary)] outline-none"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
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

        {/* Notices & Ticket Coupons */}
        <div className="space-y-2.5 px-4 pt-3 sm:px-0">
          {lastOrder && (
            <Link
              href={lastOrder.trackingUrl}
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-warm)] border-l-4 border-l-[var(--accent-primary)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              <span>
                Acompanhar seu pedido recente <span className="font-mono-num text-[var(--accent-primary)]">{lastOrder.code}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            </Link>
          )}

          {storeSettings.promoBannerActive && storeSettings.promoBannerText && (
            <div className="rounded-lg bg-[var(--accent-primary)] px-4 py-2.5 text-center text-xs font-bold text-white">
              {storeSettings.promoBannerText}
            </div>
          )}

          {ovenNow.length > 0 && (
            <div className="rounded-lg border border-[var(--brand-gold)]/50 bg-[var(--accent-warning-soft)] px-4 py-2.5 text-xs">
              <p className="font-bold text-[var(--text-primary)]">🔥 Saindo do forno agora</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ovenNow.map((o) => (
                  <span key={`${o.productId}-${o.status}-${o.bakeTime}`} className="rounded-full bg-[var(--bg-surface)] px-2.5 py-1 font-semibold text-[var(--text-primary)]">
                    {o.name} · {o.status === "NO_FORNO" ? `no forno${o.bakeTime ? ` (${o.bakeTime})` : ""}` : "quentinho"}
                  </span>
                ))}
              </div>
            </div>
          )}

          {!openStatus.isOpen && (
            <div className="rounded-lg border border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-danger)]">
              {openStatus.message}
            </div>
          )}

          {coupons.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {coupons.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(c.code);
                    showToast(`Cupom ${c.code} copiado!`);
                    setBagOpen(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs transition hover:border-[var(--accent-primary)]"
                >
                  <Tag className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span className="font-mono-num font-bold text-[var(--text-primary)]">{c.code}</span>
                  <span className="text-[var(--text-secondary)]">· {c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Sticky Search & Underlined Category Navigation */}
      <div className="sticky top-14 z-20 mt-4 border-b border-[var(--border-warm)] bg-[var(--bg-surface)]">
        <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
          <div className="flex flex-col gap-2.5 pb-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Busque por pão, café, prato ou sobremesa"
                className="w-full rounded-lg border border-transparent bg-[var(--bg-elevated)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_FILTERS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQuickTag(tag)}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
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

          <div className="flex gap-5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCategory("ALL")}
              className={`shrink-0 border-b-2 pb-2.5 text-[13px] transition-colors ${
                activeCategory === "ALL"
                  ? "border-[var(--accent-primary)] font-semibold text-[var(--accent-primary)]"
                  : "border-transparent font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tudo ({allProducts.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 border-b-2 pb-2.5 text-[13px] transition-colors ${
                  activeCategory === cat.id
                    ? "border-[var(--accent-primary)] font-semibold text-[var(--accent-primary)]"
                    : "border-transparent font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Catalog */}
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6">
        {/* "Mais pedidos" Highlight Row */}
        {showHighlights && bestSellers.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Mais pedidos
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {bestSellers.map((product) => {
                const hasDiscount =
                  product.compareAtPrice !== null && product.compareAtPrice > product.price;
                return (
                  <article
                    key={`best-${product.id}`}
                    onClick={() => setCustomizingProduct(product)}
                    className="surface-card-interactive group flex cursor-pointer flex-col overflow-hidden"
                  >
                    <div className="relative aspect-[4/3] w-full bg-[var(--bg-elevated)]">
                      <ProductPhoto
                        src={product.imageUrl}
                        alt={product.name}
                        sector={product.category?.sector}
                        className="h-full w-full rounded-none"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickAdd(product);
                        }}
                        aria-label={`Adicionar ${product.name}`}
                        className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-sm transition-colors hover:bg-[var(--accent-primary)] hover:text-white"
                      >
                        <Plus className="h-4 w-4" strokeWidth={2.5} />
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
                      <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--text-primary)]">
                        {product.name}
                      </h3>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          className={`font-mono-num text-sm font-bold ${
                            hasDiscount ? "text-[var(--accent-success)]" : "text-[var(--text-primary)]"
                          }`}
                        >
                          {formatBRL(product.price)}
                        </span>
                        {hasDiscount && product.compareAtPrice && (
                          <span className="font-mono-num text-[11px] text-[var(--text-muted)] line-through">
                            {formatBRL(product.compareAtPrice)}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Category Sections */}
        {filteredCategories.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <p className="text-base font-bold text-[var(--text-primary)]">Nenhum item encontrado</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Limpe a busca ou escolha outra categoria acima.
            </p>
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <section key={cat.id} className="space-y-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                  {cat.name}
                </h2>
                {cat.description && (
                  <p className="text-xs text-[var(--text-secondary)]">{cat.description}</p>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {(cat.products ?? []).map((product) => {
                  const hasMods = (product.modifierGroups?.length ?? 0) > 0;
                  const hasDiscount =
                    product.compareAtPrice !== null && product.compareAtPrice > product.price;
                  const discountPct =
                    hasDiscount && product.compareAtPrice
                      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
                      : 0;

                  return (
                    <article
                      key={product.id}
                      onClick={() => setCustomizingProduct(product)}
                      className="surface-card-interactive group flex cursor-pointer gap-3.5 p-3.5"
                    >
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <h3 className="text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                            {product.name}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[var(--text-secondary)]">
                            {product.description}
                          </p>
                        </div>

                        <div className="mt-3 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-mono-num text-[15px] font-bold ${
                                hasDiscount ? "text-[var(--accent-success)]" : "text-[var(--text-primary)]"
                              }`}
                            >
                              {formatBRL(product.price)}
                            </span>
                            {hasDiscount && product.compareAtPrice && (
                              <>
                                <span className="font-mono-num text-xs text-[var(--text-muted)] line-through">
                                  {formatBRL(product.compareAtPrice)}
                                </span>
                                {discountPct > 0 && (
                                  <span className="badge bg-[var(--accent-success-soft)] text-[var(--accent-success)]">
                                    -{discountPct}%
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {hasMods ? "Personalizável · " : ""}~{product.prepTimeMinutes} min
                          </p>
                        </div>
                      </div>

                      <div className="relative h-24 w-28 shrink-0 sm:h-28 sm:w-32">
                        <ProductPhoto
                          src={product.imageUrl}
                          alt={product.name}
                          sector={cat.sector}
                          className="h-full w-full"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickAdd(product);
                          }}
                          aria-label={`Adicionar ${product.name}`}
                          className="absolute bottom-1.5 right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-sm transition-colors hover:bg-[var(--accent-primary)] hover:text-white"
                        >
                          <Plus className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}

        {/* Recent verified reviews */}
        {recentReviews.length > 0 && (
          <section className="space-y-3 border-t border-[var(--border-warm)] pt-6">
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Avaliações de clientes
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {recentReviews.slice(0, 3).map((r) => (
                <article key={r.id} className="surface-card space-y-2 p-4">
                  <div className="flex items-center gap-0.5 text-[var(--brand-gold)]">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="text-[13px] leading-snug text-[var(--text-primary)]">
                    “{r.comment || "Pedido excelente e entrega rápida!"}”
                  </p>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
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
        paymentGateway={paymentGateway}
        zones={zones}
        coupons={coupons}
        crossSellProducts={crossSellProducts}
        loggedCustomer={loggedCustomer}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-36 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[var(--text-primary)] px-4 py-2 text-xs font-semibold text-[var(--bg-surface)] shadow-lg md:bottom-6"
        >
          {toast}
        </div>
      )}
    </StorefrontShell>
  );
}
