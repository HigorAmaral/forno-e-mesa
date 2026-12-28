"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CakeSlice,
  CalendarDays,
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  ShoppingBag,
  User,
  UtensilsCrossed,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useCart } from "./CartContext";
import { buildWhatsAppLink, formatBRL } from "@/lib/domain";
import type { StoreSettingsDto } from "@/lib/types";

export function StorefrontShell({
  storeSettings,
  isOpen = true,
  children,
}: {
  storeSettings: StoreSettingsDto;
  isOpen?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { count, subtotal, setBagOpen } = useCart();

  const navItems = [
    { href: "/", label: "Cardápio", icon: UtensilsCrossed },
    { href: "/reservas", label: "Reservas", icon: CalendarDays },
    { href: "/encomendas", label: "Encomendas", icon: CakeSlice },
    { href: "/conta", label: "Minha Conta", icon: User },
  ];

  const waUrl = buildWhatsAppLink(
    storeSettings.whatsapp || storeSettings.phone,
    `Olá ${storeSettings.storeName}! Gostaria de tirar uma dúvida.`,
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-warm)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="shrink-0">
            <BrandLogo storeName={storeSettings.storeName} compact />
          </Link>

          <nav aria-label="Navegação principal" className="hidden h-full items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex h-full items-center gap-1.5 border-b-2 px-3.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 text-xs font-medium sm:inline-flex ${
                isOpen ? "text-[var(--accent-success)]" : "text-[var(--accent-danger)]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isOpen ? "bg-[var(--accent-success)]" : "bg-[var(--accent-danger)]"
                }`}
              />
              {isOpen ? "Aberto" : "Fechado"}
            </span>

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setBagOpen(true)}
              aria-label="Abrir sacola"
              className="btn-primary h-9 px-3 text-xs sm:px-3.5"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Sacola</span>
              <span className="font-mono-num rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold">
                {count > 0 ? `${count} · ${formatBRL(subtotal)}` : "0"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className={`flex-1 md:pb-12 ${count > 0 ? "pb-36" : "pb-20"}`}>{children}</main>

      <footer className={`border-t border-[var(--border-warm)] bg-[var(--bg-surface)] md:pb-8 ${count > 0 ? "pb-32" : "pb-20"}`}>
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-7 sm:grid-cols-3 sm:px-6">
          <div className="space-y-1.5">
            <BrandLogo storeName={storeSettings.storeName} compact />
            <p className="text-xs text-[var(--text-secondary)]">{storeSettings.slogan}</p>
          </div>
          <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <p className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              {storeSettings.address} · {storeSettings.city}/{storeSettings.state}
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              {storeSettings.openingHoursText}
            </p>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-success)] hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Falar pelo WhatsApp
              </a>
            )}
          </div>
          <div className="flex flex-col justify-between gap-2 text-xs text-[var(--text-muted)] sm:items-end">
            <p>PIX, Cartão de Crédito/Débito, VR e Dinheiro</p>
            <Link
              href="/admin/login"
              className="btn-secondary px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            >
              <Lock className="h-3 w-3" />
              Acesso da Equipe
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Floating Bag Checkout Bar (iFood / Cardápio Web pattern) */}
      {count > 0 && (
        <div className="fixed inset-x-0 bottom-[60px] z-30 border-t border-[var(--border-warm)] bg-[var(--bg-surface)] px-3 py-2 md:hidden">
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="btn-primary flex h-11 w-full items-center justify-between px-4 text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              Ver sacola
              <span className="font-mono-num rounded bg-white/20 px-1.5 py-0.5 text-xs">
                {count} {count === 1 ? "item" : "itens"}
              </span>
            </span>
            <span className="font-mono-num font-semibold">{formatBRL(subtotal)}</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Menu mobile"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-warm)] bg-[var(--bg-surface)] md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1 px-2 pt-1.5">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-0.5 py-1.5 text-[10px] font-semibold transition-colors ${
                  active ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
