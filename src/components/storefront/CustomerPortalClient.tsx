"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { StorefrontShell } from "./StorefrontShell";
import { useCart } from "./CartContext";
import {
  formatBRL,
  formatCep,
  formatPhoneBR,
  LOYALTY_TIER_META,
  DELIVERY_STATUS_LABELS,
  type DeliveryStatus,
} from "@/lib/domain";
import type {
  CakeCustomOrderDto,
  CustomerProfileDto,
  DeliveryZoneDto,
  OrderDto,
  ProductDto,
  StoreSettingsDto,
  TableReservationDto,
} from "@/lib/types";

export function CustomerPortalClient({
  storeSettings,
  zones,
  products,
  initialCustomer,
  initialOrders,
  initialReservations,
  initialCakes,
}: {
  storeSettings: StoreSettingsDto;
  zones: DeliveryZoneDto[];
  products: ProductDto[];
  initialCustomer: CustomerProfileDto | null;
  initialOrders: OrderDto[];
  initialReservations: TableReservationDto[];
  initialCakes: CakeCustomOrderDto[];
}) {
  const router = useRouter();
  const { addItem, setBagOpen } = useCart();

  const [customer, setCustomer] = useState<CustomerProfileDto | null>(initialCustomer);
  const [orders, setOrders] = useState<OrderDto[]>(initialOrders);
  const [reservations, setReservations] = useState<TableReservationDto[]>(initialReservations);
  const [cakes, setCakes] = useState<CakeCustomOrderDto[]>(initialCakes);

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [addrLabel, setAddrLabel] = useState("Casa");
  const [addrZip, setAddrZip] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrNumber, setAddrNumber] = useState("");
  const [addrNeighborhood, setAddrNeighborhood] = useState(zones[0]?.name ?? "Centro");

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload =
        authTab === "login"
          ? { action: "login", phone: phone.trim(), pin }
          : { action: "register", name: name.trim(), phone: phone.trim(), email: email.trim(), pin };
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao acessar sua conta.");
        return;
      }
      setCustomer(json.customer);
      setOrders(json.orders ?? []);
      setReservations(json.reservations ?? []);
      setCakes(json.cakes ?? []);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/customer", { method: "DELETE" });
    setCustomer(null);
    setOrders([]);
    setReservations([]);
    setCakes([]);
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    const zone = zones.find((z) => z.name === addrNeighborhood);
    const res = await fetch("/api/auth/customer/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: addrLabel,
        zipCode: addrZip || undefined,
        street: addrStreet,
        number: addrNumber,
        neighborhood: addrNeighborhood,
        zoneId: zone?.id ?? null,
        isDefault: (customer?.addresses?.length ?? 0) === 0,
      }),
    });
    const json = await res.json();
    if (res.ok && json.address && customer) {
      setCustomer({
        ...customer,
        addresses: [json.address, ...(customer.addresses ?? [])],
      });
      setAddrStreet("");
      setAddrNumber("");
      setAddrZip("");
    }
  }

  async function handleDeleteAddress(id: number) {
    await fetch(`/api/auth/customer/addresses?id=${id}`, { method: "DELETE" });
    if (customer) {
      setCustomer({
        ...customer,
        addresses: (customer.addresses ?? []).filter((a) => a.id !== id),
      });
    }
  }

  function handleReorder(order: OrderDto) {
    for (const item of order.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod) continue;
      addItem({
        product: prod,
        qty: item.qty,
        notes: item.notes ?? "",
        selectedModifiers: item.modifiers,
      });
    }
    setBagOpen(true);
    router.push("/");
  }

  return (
    <StorefrontShell storeSettings={storeSettings} isOpen={storeSettings.isDeliveryOpen}>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {!customer ? (
          <div className="mx-auto max-w-md space-y-5">
            <div className="text-center">
              <h1 className="font-display text-3xl font-bold">Clube Forno &amp; Mesa</h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Acumule pontos, salve endereços e repita seus pedidos favoritos em 1 clique.
              </p>
            </div>

            <div className="surface-card space-y-4 p-6">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-elevated)] p-1">
                <button
                  type="button"
                  onClick={() => setAuthTab("login")}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    authTab === "login" ? "bg-[var(--bg-surface)] shadow-sm" : "text-[var(--text-secondary)]"
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab("register")}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    authTab === "register" ? "bg-[var(--bg-surface)] shadow-sm" : "text-[var(--text-secondary)]"
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              {error && (
                <div className="rounded-xl bg-[var(--accent-danger-soft)] p-3 text-xs font-semibold text-[var(--accent-danger)]">
                  {error}
                </div>
              )}

              <form onSubmit={handleAuth} className="space-y-3">
                {authTab === "register" && (
                  <label className="field-label">
                    Nome completo *
                    <input required value={name} onChange={(e) => setName(e.target.value)} className="input-field normal-case tracking-normal font-normal" />
                  </label>
                )}
                <label className="field-label">
                  WhatsApp / Telefone *
                  <input required value={phone} onChange={(e) => setPhone(formatPhoneBR(e.target.value))} placeholder="(11) 99999-9999" className="input-field font-mono-num normal-case tracking-normal font-normal" />
                </label>
                {authTab === "register" && (
                  <label className="field-label">
                    E-mail
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field normal-case tracking-normal font-normal" />
                  </label>
                )}
                <label className="field-label">
                  PIN de acesso (4+ dígitos) *
                  <input type="password" required minLength={4} value={pin} onChange={(e) => setPin(e.target.value)} className="input-field font-mono-num" />
                </label>
                <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
                  {busy ? "Aguarde..." : authTab === "login" ? "Acessar Minha Conta" : "Cadastrar e ganhar 5 pts"}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Loyalty card */}
            <section className="surface-card flex flex-wrap items-center justify-between gap-4 p-6">
              <div>
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-[var(--brand-gold)]" />
                  <span className="badge bg-[var(--brand-gold-soft)] text-[var(--brand-gold)]">
                    Nível {LOYALTY_TIER_META[customer.loyaltyTier].label}
                  </span>
                </div>
                <h1 className="font-display mt-2 text-2xl font-bold">{customer.name}</h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  {customer.phone} · {customer.visitsCount} pedido(s) · {formatBRL(customer.totalSpent)} gastos
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Saldo</p>
                  <p className="font-mono-num text-3xl font-bold text-[var(--accent-primary)]">
                    {customer.loyaltyPoints} pts
                  </p>
                </div>
                <button type="button" onClick={handleLogout} className="btn-secondary h-9 px-3 text-xs">
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Saved Addresses */}
              <section className="surface-card space-y-4 p-5">
                <h2 className="font-display flex items-center gap-2 text-lg font-bold">
                  <MapPin className="h-4 w-4 text-[var(--accent-primary)]" />
                  Endereços Salvos
                </h2>
                <div className="space-y-2">
                  {(customer.addresses ?? []).map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-xl border border-[var(--border-warm)] p-3 text-xs">
                      <div>
                        <p className="font-bold">{a.label}</p>
                        <p className="text-[var(--text-secondary)]">
                          {a.street}, {a.number} — {a.neighborhood}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(a.id)}
                        className="text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
                        aria-label="Excluir endereço"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddAddress} className="space-y-2 border-t border-[var(--border-warm)] pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Apelido (Casa)" className="input-field py-2 text-xs" />
                    <input value={addrZip} onChange={(e) => setAddrZip(formatCep(e.target.value))} placeholder="CEP" className="input-field font-mono-num py-2 text-xs" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input required value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} placeholder="Rua" className="input-field col-span-2 py-2 text-xs" />
                    <input required value={addrNumber} onChange={(e) => setAddrNumber(e.target.value)} placeholder="Nº" className="input-field py-2 text-xs" />
                  </div>
                  <div className="flex gap-2">
                    <select value={addrNeighborhood} onChange={(e) => setAddrNeighborhood(e.target.value)} className="input-field py-2 text-xs">
                      {zones.map((z) => (
                        <option key={z.id} value={z.name}>{z.name}</option>
                      ))}
                    </select>
                    <button type="submit" className="btn-secondary shrink-0 px-3 text-xs">
                      <Plus className="h-3.5 w-3.5" /> Salvar
                    </button>
                  </div>
                </form>
              </section>

              {/* Orders history with Reorder */}
              <section className="surface-card space-y-4 p-5">
                <h2 className="font-display text-lg font-bold">Meus Pedidos</h2>
                {orders.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Você ainda não realizou pedidos vinculados.</p>
                ) : (
                  <div className="space-y-2.5">
                    {orders.map((o) => (
                      <div key={o.id} className="space-y-2 rounded-xl border border-[var(--border-warm)] p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num font-bold">{o.code}</span>
                          <span className="badge bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                            {o.deliveryStatus
                              ? DELIVERY_STATUS_LABELS[o.deliveryStatus as DeliveryStatus]
                              : o.status}
                          </span>
                        </div>
                        <p className="text-[var(--text-secondary)]">
                          {o.items.map((it) => `${it.qty}x ${it.productName}`).join(", ")}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono-num font-bold text-[var(--accent-primary)]">
                            {formatBRL(o.total)}
                          </span>
                          <div className="flex gap-2">
                            {o.trackingToken && (
                              <Link
                                href={`/acompanhar/${o.code}?t=${o.trackingToken}`}
                                className="btn-secondary px-2.5 py-1 text-[11px]"
                              >
                                Acompanhar
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleReorder(o)}
                              className="btn-primary px-2.5 py-1 text-[11px]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Pedir Novamente
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(reservations.length > 0 || cakes.length > 0) && (
                  <div className="space-y-2 border-t border-[var(--border-warm)] pt-3 text-xs">
                    {reservations.map((r) => (
                      <p key={r.id} className="text-[var(--text-secondary)]">
                        Reserva <strong>{r.code}</strong>: {r.reservedFor} ({r.partySize}p) — {r.status}
                      </p>
                    ))}
                    {cakes.map((c) => (
                      <p key={c.id} className="text-[var(--text-secondary)]">
                        Encomenda <strong>{c.code}</strong>: {c.title} ({c.deliveryDate}) — {c.status}
                      </p>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </StorefrontShell>
  );
}
