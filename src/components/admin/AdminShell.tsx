"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  ChefHat,
  ClipboardList,
  CloudOff,
  CloudUpload,
  Croissant,
  ExternalLink,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Power,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Tag,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { clearPrivateServiceWorkerCache } from "@/components/pwa/ServiceWorkerRegistrar";
import { ADMIN_SECTION_ROUTES, canAccessSection, ROLE_LABELS, type AdminSectionId } from "@/lib/rbac";
import type { OperatorSessionDto } from "@/lib/types";
import { OfflineQueueModal } from "./OfflineQueueModal";
import { OfflineSyncProvider, useOfflineSync } from "./OfflineSyncProvider";

const NAV_ITEMS: Array<{ id: AdminSectionId; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Visão Geral", icon: LayoutDashboard },
  { id: "pedidos", label: "Gestor de Pedidos", icon: ClipboardList },
  { id: "pdv", label: "PDV Balcão", icon: ShoppingCart },
  { id: "kds", label: "KDS Cozinha", icon: ChefHat },
  { id: "mesas", label: "Mesas & QR Code", icon: UtensilsCrossed },
  { id: "cardapio", label: "Cardápio & Adicionais", icon: Tag },
  { id: "producao", label: "Fornadas & Bolos", icon: Croissant },
  { id: "estoque", label: "Estoque & Caixa", icon: Boxes },
  { id: "financeiro", label: "Financeiro & DRE", icon: Landmark },
  { id: "clientes", label: "Clientes & Cupons", icon: Users },
  { id: "configuracoes", label: "Configurações", icon: Settings },
];

const NAV_GROUPS: Array<{ title: string; ids: AdminSectionId[] }> = [
  { title: "Operação", ids: ["dashboard", "pedidos", "pdv", "kds", "mesas"] },
  { title: "Catálogo & Produção", ids: ["cardapio", "producao", "estoque"] },
  { title: "Gestão", ids: ["financeiro", "clientes", "configuracoes"] },
];

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
  } catch {
    // optional sound
  }
}

export function AdminShell({
  session,
  storeName,
  storeAddress,
  storePhone,
  initialDeliveryOpen,
  children,
}: {
  session: OperatorSessionDto;
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
  initialDeliveryOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <OfflineSyncProvider operatorName={session.name}>
      <AdminShellInner
        session={session}
        storeName={storeName}
        storeAddress={storeAddress}
        storePhone={storePhone}
        initialDeliveryOpen={initialDeliveryOpen}
      >
        {children}
      </AdminShellInner>
    </OfflineSyncProvider>
  );
}

function AdminShellInner({
  session,
  storeName,
  storeAddress,
  storePhone,
  initialDeliveryOpen,
  children,
}: {
  session: OperatorSessionDto;
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
  initialDeliveryOpen: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isOnline,
    manualOffline,
    pendingCount,
    isSyncing,
    authExpired,
    syncToast,
    setQueueDrawerOpen,
    syncNow,
  } = useOfflineSync();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(initialDeliveryOpen);
  const [togglingDelivery, setTogglingDelivery] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [switchPinOpen, setSwitchPinOpen] = useState(false);
  const [switchPin, setSwitchPin] = useState("");
  const [switchErr, setSwitchErr] = useState<string | null>(null);

  const allowedNav = NAV_ITEMS.filter((it) => canAccessSection(session.role, it.id));
  const canToggleStore = session.role === "ADMIN" || session.role === "GERENTE";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setCmdOpen(false);
        setSwitchPinOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const es = new EventSource("/api/events/stream");
    es.onopen = () => setLiveConnected(true);
    es.addEventListener("connected", () => setLiveConnected(true));
    es.addEventListener("update", (ev: MessageEvent) => {
      setLiveConnected(true);
      try {
        const data = JSON.parse(ev.data) as { type: string; summary?: string };
        if (data.type === "order.created" || data.type === "table.updated" || data.type === "reservation.created") {
          if (soundEnabled) playBeep();
          if (data.summary) {
            setLiveToast(data.summary);
            setTimeout(() => setLiveToast(null), 5000);
          }
        }
        window.dispatchEvent(new CustomEvent("fm-sse-update", { detail: data }));
      } catch {
        // ignore parse error
      }
    });
    es.onerror = () => {
      if (es.readyState !== EventSource.OPEN) {
        setLiveConnected(false);
      }
    };
    return () => es.close();
  }, [soundEnabled]);

  async function toggleDelivery() {
    if (!canToggleStore || togglingDelivery) return;
    setTogglingDelivery(true);
    try {
      const next = !deliveryOpen;
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeliveryOpen: next }),
      });
      if (res.ok) setDeliveryOpen(next);
    } finally {
      setTogglingDelivery(false);
    }
  }

  async function handleLogout() {
    if (
      pendingCount > 0 &&
      !window.confirm(
        `Existem ${pendingCount} venda(s) offline aguardando sincronização. Sair agora não apaga os dados deste navegador, mas exige novo login para sincronizar. Deseja continuar?`,
      )
    ) {
      return;
    }
    clearPrivateServiceWorkerCache();
    await fetch("/api/auth/operator", { method: "DELETE" }).catch(() => undefined);
    router.replace("/admin/login");
    router.refresh();
  }

  async function handleSwitchOperator(e: React.FormEvent) {
    e.preventDefault();
    setSwitchErr(null);
    const res = await fetch("/api/auth/operator", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: switchPin }),
    });
    const json = await res.json();
    if (!res.ok) {
      setSwitchErr(json.error ?? "PIN inválido.");
      return;
    }
    setSwitchPinOpen(false);
    setSwitchPin("");
    window.location.reload();
  }

  const filteredCmd = allowedNav.filter((it) =>
    it.label.toLowerCase().includes(cmdQuery.trim().toLowerCase()),
  );

  return (
    <div data-surface="admin" className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-white/10 bg-[var(--bg-shell)] text-zinc-100 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <Link href="/admin" onClick={() => setSidebarOpen(false)}>
            <BrandLogo storeName={storeName} subtitle="Operação & Gestão" light compact />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.map((group) => {
            const items = allowedNav.filter((it) => group.ids.includes(it.id));
            if (items.length === 0) return null;
            return (
              <div key={group.title} className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {group.title}
                </p>
                {items.map((item) => {
                  const href = ADMIN_SECTION_ROUTES[item.id];
                  const active =
                    item.id === "dashboard" ? pathname === "/admin" : pathname.startsWith(href);
                  return (
                    <Link
                      key={item.id}
                      href={href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-2.5 rounded-r-md border-l-2 px-3 py-2 text-[13px] transition-colors ${
                        active
                          ? "border-[var(--accent-primary)] bg-white/10 font-semibold text-white"
                          : "border-transparent font-medium text-zinc-400 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <item.icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-zinc-500"}`} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 p-3">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white"
          >
            <span>Abrir Vitrine</span>
            <ExternalLink className="h-3.5 w-3.5 text-zinc-500" />
          </Link>
          <div className="flex items-center justify-between gap-2 rounded-md bg-white/5 p-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{session.name}</p>
              <p className="text-[11px] font-medium text-zinc-400">
                {ROLE_LABELS[session.role]}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setSwitchPinOpen(true)}
                title="Trocar operador (PIN)"
                className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Sair"
                className="rounded-md p-1.5 text-zinc-400 hover:bg-red-500/20 hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-[var(--border-warm)] bg-[var(--bg-surface)] px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="btn-secondary h-9 w-9 p-0 lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="btn-secondary hidden h-8 gap-2 px-3 text-xs text-[var(--text-muted)] sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              Navegação rápida...
              <kbd className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                !isOnline
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : isSyncing
                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : liveConnected
                      ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                      : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
              }`}
            >
              {!isOnline ? (
                <WifiOff className="h-3 w-3" />
              ) : isSyncing ? (
                <RefreshCw className="h-3 w-3 animate-spin" />
              ) : (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    liveConnected ? "bg-[var(--accent-success)]" : "bg-[var(--text-muted)]"
                  }`}
                />
              )}
              {!isOnline
                ? "Modo Offline"
                : isSyncing
                  ? "Sincronizando..."
                  : liveConnected
                    ? "Tempo real"
                    : "Reconectando"}
            </span>

            <button
              type="button"
              onClick={() => setQueueDrawerOpen(true)}
              title="Central de Contingência Offline e Fila"
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                pendingCount > 0 || !isOnline
                  ? "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                  : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              {!isOnline ? <CloudOff className="h-3.5 w-3.5" /> : <CloudUpload className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">
                {pendingCount > 0 ? `Fila (${pendingCount})` : "Offline"}
              </span>
              {pendingCount > 0 && (
                <span className="font-mono-num inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white md:hidden">
                  {pendingCount}
                </span>
              )}
            </button>

            {canToggleStore && (
              <button
                type="button"
                disabled={togglingDelivery}
                onClick={toggleDelivery}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                  deliveryOpen
                    ? "border-[var(--accent-success)]/35 bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                    : "border-[var(--accent-danger)]/35 bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {deliveryOpen ? "Delivery Aberto" : "Delivery Pausado"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              title={soundEnabled ? "Silenciar alertas" : "Ativar som de novos pedidos"}
              className="btn-secondary h-8 w-8 p-0"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[var(--text-muted)]" />}
            </button>

            <ThemeToggle />
          </div>
        </header>

        {(!isOnline || authExpired || (isOnline && pendingCount > 0)) && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs font-semibold sm:px-6 ${
              !isOnline || authExpired
                ? "border-amber-500/35 bg-amber-500/15 text-amber-900 dark:text-amber-200"
                : "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {!isOnline ? (
                <WifiOff className="h-4 w-4 shrink-0" />
              ) : authExpired ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CloudUpload className="h-4 w-4 shrink-0" />
              )}
              <span>
                {!isOnline
                  ? manualOffline
                    ? "Modo Contingência Offline (manual) ativo — vendas no PDV continuam normalmente com PIX offline, cupom 80mm e sincronização automática."
                    : "Modo Contingência Offline ativo — vendas no PDV continuam normalmente com PIX offline, cupom 80mm e sincronização automática."
                  : authExpired
                    ? "Sessão expirada: suas vendas offline permanecem salvas neste navegador. Faça login para concluir a sincronização."
                    : `${pendingCount} venda(s) offline aguardando sincronização com o servidor.`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!isOnline && pathname !== "/admin/pdv" && (
                <a
                  href="/admin/pdv"
                  className="rounded-md bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
                >
                  Abrir PDV Offline
                </a>
              )}
              {isOnline && !authExpired && pendingCount > 0 && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => void syncNow({ includeErrors: true })}
                  className="rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
                >
                  {isSyncing ? "Sincronizando..." : "Sincronizar agora"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setQueueDrawerOpen(true)}
                className="rounded-md border border-current/25 px-2.5 py-1 text-[11px] font-bold hover:bg-black/5"
              >
                Gerenciar fila
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Command Palette */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-20 backdrop-blur-xs"
          onClick={() => setCmdOpen(false)}
        >
          <div role="dialog" aria-modal="true" aria-label="Navegação rápida" className="surface-card animate-modal w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-[var(--border-warm)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Ir para módulo..."
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto p-2">
              {filteredCmd.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => {
                    setCmdOpen(false);
                    setCmdQuery("");
                    router.push(ADMIN_SECTION_ROUTES[it.id]);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-[var(--bg-elevated)]"
                >
                  <it.icon className="h-4 w-4 text-[var(--accent-primary)]" />
                  {it.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick Operator Switch Modal */}
      {switchPinOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setSwitchPinOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Trocar Operador"
            onSubmit={handleSwitchOperator}
            onClick={(e) => e.stopPropagation()}
            className="surface-card animate-modal w-full max-w-xs space-y-4 p-5"
          >
            <h3 className="font-display text-lg font-bold">Trocar Operador</h3>
            <p className="text-xs text-[var(--text-secondary)]">Digite o PIN do próximo operador:</p>
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              required
              value={switchPin}
              onChange={(e) => setSwitchPin(e.target.value)}
              className="input-field font-mono-num text-center text-lg tracking-[0.35em]"
            />
            {switchErr && <p className="text-xs font-semibold text-[var(--accent-danger)]">{switchErr}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setSwitchPinOpen(false)} className="btn-secondary flex-1 py-2 text-xs">
                Cancelar
              </button>
              <button type="submit" className="btn-primary flex-1 py-2 text-xs">
                Trocar
              </button>
            </div>
          </form>
        </div>
      )}

      {(liveToast || syncToast) && (
        <div
          role="alert"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-bold text-white shadow-2xl ${
            syncToast && !liveToast ? "bg-[var(--accent-success)]" : "bg-[var(--accent-primary)]"
          }`}
        >
          {syncToast && !liveToast ? (
            <CloudUpload className="h-4 w-4" />
          ) : (
            <ClipboardList className="h-4 w-4" />
          )}
          <span>{liveToast ?? syncToast}</span>
          <Link href="/admin/pedidos" className="rounded-lg bg-white/20 px-2 py-1 hover:bg-white/30">
            Ver
          </Link>
        </div>
      )}

      <OfflineQueueModal
        storeName={storeName}
        storeAddress={storeAddress}
        storePhone={storePhone}
      />
    </div>
  );
}
