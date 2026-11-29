"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  CakeSlice,
  CalendarDays,
  Home,
  Lock,
  Truck,
} from "lucide-react";
import { CoffeeSteamEmblem } from "./CafeAtmosphere";
import { ThemeToggleButton } from "./ThemeToggleButton";

interface CustomerNavShellProps {
  storeName?: string;
  openingHours?: string;
  isDeliveryOpen?: boolean;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  onStaffClick?: () => void;
  hideBottomDock?: boolean;
  children: React.ReactNode;
}

const CUSTOMER_NAV_ITEMS = [
  { href: "/", label: "Início", shortLabel: "Início", icon: Home },
  { href: "/delivery", label: "Delivery", shortLabel: "Delivery", icon: Truck },
  { href: "/reservas", label: "Reservas", shortLabel: "Reservas", icon: CalendarDays },
  { href: "/encomendas", label: "Encomendas", shortLabel: "Bolos", icon: CakeSlice },
  { href: "/conta", label: "Clube", shortLabel: "Clube", icon: Award },
] as const;

export function CustomerNavShell({
  storeName = "Forno & Mesa",
  openingHours = "Ter–Dom · 07:00 às 22:00",
  isDeliveryOpen = true,
  subtitle,
  rightSlot,
  onStaffClick,
  hideBottomDock = false,
  children,
}: CustomerNavShellProps) {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Brand Header */}
      <header className="fm-topbar sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-3 transition hover:opacity-90"
          >
            <CoffeeSteamEmblem size="sm" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display truncate text-base font-bold leading-tight text-[var(--text-primary)] sm:text-lg">
                  {storeName}
                </span>
                <span
                  className={`chip hidden sm:inline-flex ${
                    isDeliveryOpen
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isDeliveryOpen ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {isDeliveryOpen ? "Aberto agora" : "Delivery pausado"}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {subtitle ?? openingHours}
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Pills */}
          <nav
            aria-label="Navegação do cliente"
            className="hidden items-center gap-1 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-elevated)]/80 p-1 lg:flex"
          >
            {CUSTOMER_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {rightSlot}
            {onStaffClick ? (
              <button
                type="button"
                onClick={onStaffClick}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold lg:hidden"
              >
                <Lock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Equipe
              </button>
            ) : (
              <Link
                href="/login"
                className="btn-secondary hidden items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold sm:inline-flex"
              >
                <Lock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Equipe
              </Link>
            )}
            <ThemeToggleButton variant="surface" className="rounded-xl" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className={`flex-1 ${hideBottomDock ? "" : "pb-24 lg:pb-8"}`}>
        {children}
      </div>

      {/* Desktop Brand Footer */}
      <footer className="hidden border-t border-[var(--border-warm)] bg-[var(--bg-surface)]/70 py-5 lg:block">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-[var(--text-primary)]">
              {storeName}
            </span>
            <span>·</span>
            <span>{openingHours}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/delivery" className="hover:text-[var(--accent-primary)]">
              Cardápio Delivery
            </Link>
            <Link href="/reservas" className="hover:text-[var(--accent-primary)]">
              Reservar Mesa
            </Link>
            <Link href="/encomendas" className="hover:text-[var(--accent-primary)]">
              Encomendar Bolos
            </Link>
            <Link href="/conta" className="hover:text-[var(--accent-primary)]">
              Clube Fidelidade
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)] hover:underline"
            >
              <Lock className="h-3 w-3" /> Área da Equipe
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Native Bottom Navigation Dock */}
      {!hideBottomDock && (
        <nav
          aria-label="Navegação mobile do cliente"
          className="fm-mobile-dock safe-bottom fixed inset-x-0 bottom-0 z-30 flex items-center justify-around px-1.5 pt-1.5 lg:hidden"
        >
          {CUSTOMER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-w-[58px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-bold transition ${
                  active
                    ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
