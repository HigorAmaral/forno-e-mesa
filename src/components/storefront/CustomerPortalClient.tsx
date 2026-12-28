"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CakeSlice,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { StorefrontShell } from "./StorefrontShell";
import { useCart } from "./CartContext";
import {
  buildWhatsAppLink,
  calculateCakeBalanceDue,
  channelLabel,
  DELIVERY_STATUS_LABELS,
  formatBRL,
  formatCep,
  formatPhoneBR,
  LOYALTY_TIER_META,
  ORDER_STATUS_LABELS,
  paymentMethodLabel,
  type DeliveryStatus,
  type LoyaltyTier,
  type OrderStatus,
} from "@/lib/domain";
import type {
  CakeCustomOrderDto,
  CustomerAddressDto,
  CustomerProfileDto,
  DeliveryZoneDto,
  OrderDto,
  ProductDto,
  StoreSettingsDto,
} from "@/lib/types";

type AuthMode = "login" | "register" | "recover";
type PortalTab = "pedidos" | "encomendas" | "enderecos" | "dados" | "seguranca";
type OrderFilter = "ALL" | "ACTIVE" | "DELIVERED";

const ADDRESS_LABELS = ["Casa", "Trabalho", "Outro"] as const;

const TIER_ORDER: LoyaltyTier[] = ["BRONZE", "PRATA", "OURO", "DIAMANTE"];

const TIER_BADGE_CLASSES: Record<LoyaltyTier, string> = {
  BRONZE: "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
  PRATA: "bg-zinc-100 text-zinc-700 border border-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700",
  OURO: "bg-[var(--brand-gold-soft)] text-[var(--brand-gold)] border border-amber-300/60",
  DIAMANTE: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--accent-primary)]/25",
};

const CAKE_STATUS_LABELS: Record<string, string> = {
  ORCAMENTO: "Orçamento",
  CONFIRMADA: "Confirmada",
  PRODUCAO: "Em produção",
  PRONTA: "Pronta",
  ENTREGUE: "Entregue",
  CANCELADA: "Cancelada",
};

const CAKE_STATUS_CLASSES: Record<string, string> = {
  ORCAMENTO: "bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  CONFIRMADA: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  PRODUCAO: "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]",
  PRONTA: "bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
  ENTREGUE: "bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
  CANCELADA: "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]",
};

function evaluatePasswordStrength(pwd: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
  colorVar: string;
} {
  if (!pwd) {
    return { score: 0, label: "", colorVar: "var(--border-strong)" };
  }
  const hasLower = /[a-z]/.test(pwd);
  const hasUpper = /[A-Z]/.test(pwd);
  const hasDigit = /\d/.test(pwd);
  const hasSymbol = /[^a-zA-Z0-9]/.test(pwd);
  const classes = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  if (pwd.length >= 8 && classes >= 2) {
    return { score: 3, label: "Forte", colorVar: "var(--accent-success)" };
  }
  if (pwd.length >= 6 || (pwd.length >= 5 && classes >= 2)) {
    return { score: 2, label: "Média", colorVar: "var(--accent-warning)" };
  }
  return { score: 1, label: "Fraca", colorVar: "var(--accent-danger)" };
}

function formatDateTimeBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

function formatDateOnlyBR(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return value;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "FM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchZoneByNeighborhood(
  neighborhood: string,
  zones: DeliveryZoneDto[],
): DeliveryZoneDto | null {
  if (!neighborhood) return null;
  const target = normalizeForMatch(neighborhood);
  return (
    zones.find((z) => {
      const zName = normalizeForMatch(z.name);
      return zName === target || zName.includes(target) || target.includes(zName);
    }) ?? null
  );
}

function isOrderDelivered(order: OrderDto): boolean {
  return order.deliveryStatus === "ENTREGUE" || order.status === "ENTREGUE";
}

function isOrderCanceled(order: OrderDto): boolean {
  return order.deliveryStatus === "CANCELADO" || order.status === "CANCELADO";
}

function orderStatusText(order: OrderDto): string {
  if (order.deliveryStatus && order.deliveryStatus in DELIVERY_STATUS_LABELS) {
    return DELIVERY_STATUS_LABELS[order.deliveryStatus as DeliveryStatus];
  }
  if (order.status in ORDER_STATUS_LABELS) {
    return ORDER_STATUS_LABELS[order.status as OrderStatus];
  }
  return order.status;
}

function orderStatusBadgeClass(order: OrderDto): string {
  if (isOrderCanceled(order)) {
    return "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]";
  }
  if (isOrderDelivered(order)) {
    return "bg-[var(--accent-success-soft)] text-[var(--accent-success)]";
  }
  if (order.deliveryStatus === "SAIU_ENTREGA" || order.status === "PRONTO") {
    return "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300";
  }
  return "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]";
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = evaluatePasswordStrength(password);
  if (strength.score === 0) return null;
  return (
    <div className="mt-1 space-y-1">
      <div className="grid grid-cols-3 gap-1">
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            className="h-1 rounded-full transition-colors"
            style={{
              backgroundColor:
                step <= strength.score ? strength.colorVar : "var(--bg-subtle)",
            }}
          />
        ))}
      </div>
      <p className="text-[11px] font-medium" style={{ color: strength.colorVar }}>
        Segurança da senha: {strength.label}
      </p>
    </div>
  );
}

export function CustomerPortalClient({
  storeSettings,
  zones,
  products,
  initialCustomer,
  initialOrders,
  initialCakes,
}: {
  storeSettings: StoreSettingsDto;
  zones: DeliveryZoneDto[];
  products: ProductDto[];
  initialCustomer: CustomerProfileDto | null;
  initialOrders: OrderDto[];
  initialCakes: CakeCustomOrderDto[];
}) {
  const router = useRouter();
  const { addItem, setBagOpen } = useCart();

  const [customer, setCustomer] = useState<CustomerProfileDto | null>(initialCustomer);
  const [orders, setOrders] = useState<OrderDto[]>(initialOrders);
  const [cakes, setCakes] = useState<CakeCustomOrderDto[]>(initialCakes);

  // Global feedback banners
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Unauthenticated state
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [busy, setBusy] = useState(false);

  // Login fields
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false);

  // Register fields
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regNotes, setRegNotes] = useState("");
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [showRegConfirmPwd, setShowRegConfirmPwd] = useState(false);
  const [regShowAddress, setRegShowAddress] = useState(false);
  const [regAddrLabel, setRegAddrLabel] = useState<string>("Casa");
  const [regAddrZip, setRegAddrZip] = useState("");
  const [regAddrStreet, setRegAddrStreet] = useState("");
  const [regAddrNumber, setRegAddrNumber] = useState("");
  const [regAddrComplement, setRegAddrComplement] = useState("");
  const [regAddrNeighborhood, setRegAddrNeighborhood] = useState(zones[0]?.name ?? "Centro");
  const [regAddrReference, setRegAddrReference] = useState("");
  const [regCepLoading, setRegCepLoading] = useState(false);
  const [regCepMsg, setRegCepMsg] = useState<string | null>(null);

  // Recovery fields
  const [recoverStep, setRecoverStep] = useState<1 | 2>(1);
  const [recoverPhone, setRecoverPhone] = useState("");
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverMaskedEmail, setRecoverMaskedEmail] = useState("");
  const [recoverGeneratedCode, setRecoverGeneratedCode] = useState("");
  const [recoverDelivered, setRecoverDelivered] = useState(false);
  const [recoverCodeInput, setRecoverCodeInput] = useState("");
  const [recoverNewPwd, setRecoverNewPwd] = useState("");
  const [recoverConfirmPwd, setRecoverConfirmPwd] = useState("");
  const [showRecoverPwd, setShowRecoverPwd] = useState(false);
  const [showRecoverConfirmPwd, setShowRecoverConfirmPwd] = useState(false);

  // Authenticated hub state
  const [activeTab, setActiveTab] = useState<PortalTab>("pedidos");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("ALL");

  // Profile edit form
  const [profileName, setProfileName] = useState(initialCustomer?.name ?? "");
  const [profileEmail, setProfileEmail] = useState(initialCustomer?.email ?? "");
  const [profileFavorite, setProfileFavorite] = useState(initialCustomer?.favoriteItem ?? "");
  const [profileNotes, setProfileNotes] = useState(initialCustomer?.notes ?? "");
  const [profileBusy, setProfileBusy] = useState(false);

  // Password change form
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmNewPwd, setConfirmNewPwd] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmNewPwd, setShowConfirmNewPwd] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);

  // Addresses tab form
  const [addrLabel, setAddrLabel] = useState<string>("Casa");
  const [addrZip, setAddrZip] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrNumber, setAddrNumber] = useState("");
  const [addrComplement, setAddrComplement] = useState("");
  const [addrNeighborhood, setAddrNeighborhood] = useState(zones[0]?.name ?? "Centro");
  const [addrReference, setAddrReference] = useState("");
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addrCepLoading, setAddrCepLoading] = useState(false);
  const [addrCepMsg, setAddrCepMsg] = useState<string | null>(null);
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrActionId, setAddrActionId] = useState<number | null>(null);

  function syncProfileForm(next: CustomerProfileDto) {
    setProfileName(next.name);
    setProfileEmail(next.email ?? "");
    setProfileFavorite(next.favoriteItem ?? "");
    setProfileNotes(next.notes ?? "");
  }

  function applyAuthenticatedPayload(
    data: {
      customer: CustomerProfileDto;
      orders?: OrderDto[];
      cakes?: CakeCustomOrderDto[];
    },
    banner?: string,
  ) {
    setCustomer(data.customer);
    setOrders(data.orders ?? []);
    setCakes(data.cakes ?? []);
    syncProfileForm(data.customer);
    setActiveTab("pedidos");
    setOrderFilter("ALL");
    setError(null);
    setSuccessMsg(banner ?? null);
  }

  function switchAuthMode(next: AuthMode) {
    setAuthMode(next);
    setError(null);
    setSuccessMsg(null);
    if (next === "recover") {
      setRecoverStep(1);
      setRecoverGeneratedCode("");
      setRecoverCodeInput("");
      if (loginIdentifier.includes("@")) {
        setRecoverEmail(loginIdentifier.trim());
      } else if (loginIdentifier.trim()) {
        setRecoverPhone(formatPhoneBR(loginIdentifier));
      }
    }
  }

  function handleLoginIdentifierChange(value: string) {
    if (value && /^[\d\s()-]+$/.test(value)) {
      setLoginIdentifier(formatPhoneBR(value));
    } else {
      setLoginIdentifier(value);
    }
  }

  async function lookupCep(
    rawCep: string,
    setLoading: (v: boolean) => void,
    setMsg: (m: string | null) => void,
    onFound: (data: { street: string; complement: string; neighborhood: string }) => void,
  ) {
    const digits = rawCep.replace(/\D/g, "");
    if (digits.length !== 8) {
      setMsg("Informe um CEP com 8 dígitos para buscar.");
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/cep/${digits}`);
      const json = await res.json();
      if (!res.ok) {
        setMsg(json.error ?? "CEP não encontrado. Preencha manualmente.");
        return;
      }
      onFound({
        street: json.street ?? "",
        complement: json.complement ?? "",
        neighborhood: json.neighborhood ?? "",
      });
      setMsg("Endereço preenchido automaticamente.");
    } catch {
      setMsg("Não foi possível consultar o CEP agora. Preencha manualmente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!loginIdentifier.trim()) {
      setError("Informe seu WhatsApp ou e-mail.");
      return;
    }
    if (loginPassword.length < 4) {
      setError("A senha deve ter pelo menos 4 caracteres.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          identifier: loginIdentifier.trim(),
          pin: loginPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "WhatsApp/e-mail ou senha incorretos.");
        return;
      }
      setLoginPassword("");
      applyAuthenticatedPayload(json, `Bem-vindo(a) de volta, ${json.customer.name.split(" ")[0]}!`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (regPassword.length < 4) {
      setError("Crie uma senha com pelo menos 4 caracteres.");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError("As senhas não conferem.");
      return;
    }

    let addressPayload:
      | {
          label: string;
          zipCode?: string;
          street: string;
          number: string;
          complement?: string;
          neighborhood: string;
          reference?: string;
          zoneId: number | null;
          isDefault: boolean;
        }
      | undefined;

    if (regShowAddress) {
      const hasAnyAddrField =
        regAddrStreet.trim() || regAddrNumber.trim() || regAddrZip.trim() || regAddrComplement.trim();
      if (hasAnyAddrField) {
        if (regAddrStreet.trim().length < 3 || !regAddrNumber.trim()) {
          setError("Para salvar o endereço no cadastro, preencha Rua e Número.");
          return;
        }
        const matchedZone = zones.find((z) => z.name === regAddrNeighborhood);
        addressPayload = {
          label: regAddrLabel.trim() || "Casa",
          zipCode: regAddrZip.trim() || undefined,
          street: regAddrStreet.trim(),
          number: regAddrNumber.trim(),
          complement: regAddrComplement.trim() || undefined,
          neighborhood: regAddrNeighborhood.trim(),
          reference: regAddrReference.trim() || undefined,
          zoneId: matchedZone?.id ?? null,
          isDefault: true,
        };
      }
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          name: regName.trim(),
          phone: regPhone.trim(),
          email: regEmail.trim(),
          pin: regPassword,
          notes: regNotes.trim() || undefined,
          address: addressPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível criar sua conta.");
        return;
      }
      setRegPassword("");
      setRegConfirmPassword("");
      applyAuthenticatedPayload(
        json,
        "Conta criada com sucesso! Você ganhou 5 pontos de boas-vindas no Clube Forno & Mesa.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestRecovery(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_recovery",
          phone: recoverPhone.trim(),
          email: recoverEmail.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível gerar o código de verificação.");
        return;
      }
      setRecoverMaskedEmail(json.maskedEmail ?? "");
      setRecoverDelivered(Boolean(json.delivered));
      setRecoverGeneratedCode(json.verificationCode ?? "");
      setRecoverCodeInput("");
      setRecoverStep(2);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!/^\d{6}$/.test(recoverCodeInput.trim())) {
      setError("Informe o código de verificação de 6 dígitos.");
      return;
    }
    if (recoverNewPwd.length < 4) {
      setError("A nova senha deve ter pelo menos 4 caracteres.");
      return;
    }
    if (recoverNewPwd !== recoverConfirmPwd) {
      setError("A confirmação de senha não confere.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_password",
          code: recoverCodeInput.trim(),
          newPin: recoverNewPwd,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível redefinir sua senha.");
        return;
      }
      setRecoverStep(1);
      setRecoverGeneratedCode("");
      setRecoverCodeInput("");
      setRecoverNewPwd("");
      setRecoverConfirmPwd("");
      applyAuthenticatedPayload(json, "Senha redefinida com sucesso! Você já está conectado(a).");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/customer", { method: "DELETE" });
    setCustomer(null);
    setOrders([]);
    setCakes([]);
    setAddrLabel("Casa");
    setAddrZip("");
    setAddrStreet("");
    setAddrNumber("");
    setAddrComplement("");
    setAddrReference("");
    setAddrIsDefault(false);
    setAddrCepMsg(null);
    setRegShowAddress(false);
    setCurrentPwd("");
    setNewPwd("");
    setConfirmNewPwd("");
    setError(null);
    setSuccessMsg(null);
    setAuthMode("login");
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setProfileBusy(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_profile",
          name: profileName.trim(),
          email: profileEmail.trim(),
          favoriteItem: profileFavorite.trim(),
          notes: profileNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao atualizar perfil.");
        return;
      }
      if (json.customer) {
        setCustomer(json.customer);
        syncProfileForm(json.customer);
      }
      setSuccessMsg("Seus dados foram salvos com sucesso.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (newPwd.length < 4) {
      setError("A nova senha deve ter pelo menos 4 caracteres.");
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setError("A confirmação da nova senha não confere.");
      return;
    }
    setPwdBusy(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPin: currentPwd,
          newPin: newPwd,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Não foi possível alterar a senha.");
        return;
      }
      setCurrentPwd("");
      setNewPwd("");
      setConfirmNewPwd("");
      setSuccessMsg("Senha atualizada com sucesso.");
    } finally {
      setPwdBusy(false);
    }
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setAddrBusy(true);
    try {
      const zone = zones.find((z) => z.name === addrNeighborhood);
      const res = await fetch("/api/auth/customer/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: addrLabel.trim() || "Casa",
          zipCode: addrZip.trim() || undefined,
          street: addrStreet.trim(),
          number: addrNumber.trim(),
          complement: addrComplement.trim() || undefined,
          neighborhood: addrNeighborhood.trim(),
          reference: addrReference.trim() || undefined,
          zoneId: zone?.id ?? null,
          isDefault: addrIsDefault || (customer?.addresses?.length ?? 0) === 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao salvar endereço.");
        return;
      }
      if (customer) {
        const nextAddresses: CustomerAddressDto[] =
          json.addresses ?? [json.address, ...(customer.addresses ?? [])];
        setCustomer({ ...customer, addresses: nextAddresses });
      }
      setAddrZip("");
      setAddrStreet("");
      setAddrNumber("");
      setAddrComplement("");
      setAddrReference("");
      setAddrIsDefault(false);
      setAddrCepMsg(null);
      setSuccessMsg("Endereço salvo com sucesso.");
    } finally {
      setAddrBusy(false);
    }
  }

  async function handleSetDefaultAddress(id: number) {
    setError(null);
    setSuccessMsg(null);
    setAddrActionId(id);
    try {
      const res = await fetch("/api/auth/customer/addresses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, setDefault: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao definir endereço principal.");
        return;
      }
      if (customer && json.addresses) {
        setCustomer({ ...customer, addresses: json.addresses });
      }
      setSuccessMsg("Endereço principal atualizado.");
    } finally {
      setAddrActionId(null);
    }
  }

  async function handleDeleteAddress(id: number) {
    setError(null);
    setSuccessMsg(null);
    setAddrActionId(id);
    try {
      const res = await fetch(`/api/auth/customer/addresses?id=${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao excluir endereço.");
        return;
      }
      if (customer) {
        const nextAddresses: CustomerAddressDto[] =
          json.addresses ?? (customer.addresses ?? []).filter((a) => a.id !== id);
        setCustomer({ ...customer, addresses: nextAddresses });
      }
      setSuccessMsg("Endereço removido.");
    } finally {
      setAddrActionId(null);
    }
  }

  function handleReorder(order: OrderDto) {
    let addedCount = 0;
    for (const item of order.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod) continue;
      addItem({
        product: prod,
        qty: item.qty,
        notes: item.notes ?? "",
        selectedModifiers: item.modifiers,
      });
      addedCount += 1;
    }
    if (addedCount === 0) {
      setError("Os itens deste pedido não estão mais disponíveis no cardápio.");
      return;
    }
    setBagOpen(true);
    router.push("/");
  }

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => !isOrderDelivered(o) && !isOrderCanceled(o)).length,
    [orders],
  );
  const deliveredOrdersCount = useMemo(
    () => orders.filter((o) => isOrderDelivered(o)).length,
    [orders],
  );
  const filteredOrders = useMemo(() => {
    if (orderFilter === "ACTIVE") {
      return orders.filter((o) => !isOrderDelivered(o) && !isOrderCanceled(o));
    }
    if (orderFilter === "DELIVERED") {
      return orders.filter((o) => isOrderDelivered(o));
    }
    return orders;
  }, [orders, orderFilter]);

  const supportWhatsAppUrl = buildWhatsAppLink(
    storeSettings.whatsapp,
    "Olá! Esqueci meu e-mail cadastrado no Clube Forno & Mesa e preciso recuperar o acesso à minha conta.",
  );

  const redeemTarget = Math.max(1, storeSettings.loyaltyRedeemPoints);
  const redeemPct = customer ? Math.min(100, Math.round((customer.loyaltyPoints / redeemTarget) * 100)) : 0;
  const canRedeem = customer ? customer.loyaltyPoints >= redeemTarget : false;
  const tierMeta = customer ? LOYALTY_TIER_META[customer.loyaltyTier] : null;
  const tierProgressPct = (() => {
    if (!customer || !tierMeta) return 0;
    if (tierMeta.nextAt === null) return 100;
    const prevFloor =
      customer.loyaltyTier === "BRONZE"
        ? 0
        : customer.loyaltyTier === "PRATA"
          ? 15
          : 40;
    const span = Math.max(1, tierMeta.nextAt - prevFloor);
    return Math.max(0, Math.min(100, Math.round(((customer.loyaltyPoints - prevFloor) / span) * 100)));
  })();

  const regPasswordsMismatch =
    regConfirmPassword.length > 0 && regPassword !== regConfirmPassword;
  const recoverPasswordsMismatch =
    recoverConfirmPwd.length > 0 && recoverNewPwd !== recoverConfirmPwd;
  const changePasswordsMismatch =
    confirmNewPwd.length > 0 && newPwd !== confirmNewPwd;

  const savedAddresses = customer?.addresses ?? [];

  return (
    <StorefrontShell storeSettings={storeSettings} isOpen={storeSettings.isDeliveryOpen}>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {!customer ? (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_440px]">
            {/* Left column: Clube benefits & tiers */}
            <section className="surface-card space-y-6 p-6 sm:p-7">
              <div className="space-y-2">
                <span className="badge bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                  <Award className="h-3.5 w-3.5" />
                  Clube {storeSettings.storeName}
                </span>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  Sua conta para pedir mais rápido e ganhar vantagens
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  Cadastre-se gratuitamente para acumular pontos a cada pedido, salvar seus endereços de entrega e acompanhar suas encomendas em um só lugar.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                    <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
                    5 pontos de boas-vindas
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    A cada {storeSettings.loyaltyRedeemPoints} pts você resgata{" "}
                    <strong className="font-mono-num text-[var(--text-primary)]">
                      {formatBRL(storeSettings.loyaltyRedeemValue)}
                    </strong>{" "}
                    de desconto.
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                    <MapPin className="h-4 w-4 text-[var(--accent-primary)]" />
                    Endereços com CEP
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Salve Casa, Trabalho ou outros locais com busca automática de CEP e bairro.
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                    <RotateCcw className="h-4 w-4 text-[var(--accent-primary)]" />
                    Pedir novamente em 1 clique
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Repita seu histórico com adicionais e observações direto na sacola.
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                    <CakeSlice className="h-4 w-4 text-[var(--accent-primary)]" />
                    Encomendas organizadas
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Acompanhe datas, status de produção, sinal pago e saldo das suas encomendas.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-[var(--border-warm)] pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Níveis do programa de fidelidade
                </p>
                <div className="overflow-x-auto rounded-lg border border-[var(--border-warm)]">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Nível</th>
                        <th>Pontuação</th>
                        <th>Vantagem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIER_ORDER.map((tier) => {
                        const rangeLabel =
                          tier === "BRONZE"
                            ? "0–14 pts"
                            : tier === "PRATA"
                              ? "15–39 pts"
                              : tier === "OURO"
                                ? "40–99 pts"
                                : "100+ pts";
                        return (
                          <tr key={tier}>
                            <td>
                              <span className={`badge ${TIER_BADGE_CLASSES[tier]}`}>
                                {LOYALTY_TIER_META[tier].label}
                              </span>
                            </td>
                            <td className="font-mono-num whitespace-nowrap text-xs font-medium text-[var(--text-primary)]">
                              {rangeLabel}
                            </td>
                            <td className="text-xs text-[var(--text-secondary)]">
                              {LOYALTY_TIER_META[tier].perk}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Right column: Auth card */}
            <section className="surface-card space-y-5 p-5 sm:p-6">
              {authMode === "recover" ? (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => switchAuthMode("login")}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Voltar para Entrar
                  </button>
                  <h2 className="font-display pt-1 text-xl font-bold text-[var(--text-primary)]">
                    Recuperar senha
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {recoverStep === 1
                      ? "Confirme seu WhatsApp e e-mail cadastrados para gerar um código de verificação."
                      : "Use o código gerado abaixo para definir uma nova senha e acessar sua conta."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 border-b border-[var(--border-warm)]">
                  <button
                    type="button"
                    onClick={() => switchAuthMode("login")}
                    className={`border-b-2 pb-3 text-sm font-semibold transition-colors ${
                      authMode === "login"
                        ? "border-[var(--accent-primary)] text-[var(--accent-primary)]"
                        : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAuthMode("register")}
                    className={`border-b-2 pb-3 text-sm font-semibold transition-colors ${
                      authMode === "register"
                        ? "border-[var(--accent-primary)] text-[var(--accent-primary)]"
                        : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--accent-danger)]/25 bg-[var(--accent-danger-soft)] p-3 text-xs font-medium text-[var(--accent-danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--accent-success)]/25 bg-[var(--accent-success-soft)] p-3 text-xs font-medium text-[var(--accent-success)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* LOGIN FORM */}
              {authMode === "login" && (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <label className="field-label">
                    WhatsApp ou E-mail *
                    <input
                      required
                      type="text"
                      autoComplete="username"
                      value={loginIdentifier}
                      onChange={(e) => handleLoginIdentifierChange(e.target.value)}
                      placeholder="(11) 99999-9999 ou voce@email.com"
                      className="input-field font-mono-num font-normal"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="login-password" className="text-xs font-semibold text-[var(--text-secondary)]">
                        Senha *
                      </label>
                      <button
                        type="button"
                        onClick={() => switchAuthMode("recover")}
                        className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                      >
                        Esqueci minha senha
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        required
                        minLength={4}
                        type={showLoginPwd ? "text" : "password"}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Digite sua senha"
                        className="input-field pr-10 font-normal"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPwd((v) => !v)}
                        aria-label={showLoginPwd ? "Ocultar senha" : "Mostrar senha"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showLoginPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
                    {busy ? "Entrando..." : "Entrar na minha conta"}
                  </button>

                  <p className="text-center text-xs text-[var(--text-secondary)]">
                    Ainda não faz parte do clube?{" "}
                    <button
                      type="button"
                      onClick={() => switchAuthMode("register")}
                      className="font-semibold text-[var(--accent-primary)] hover:underline"
                    >
                      Criar conta grátis
                    </button>
                  </p>
                </form>
              )}

              {/* REGISTER FORM */}
              {authMode === "register" && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <label className="field-label">
                    Nome completo *
                    <input
                      required
                      minLength={2}
                      autoComplete="name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Ex.: Mariana Souza"
                      className="input-field font-normal"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="field-label">
                      WhatsApp *
                      <input
                        required
                        type="tel"
                        autoComplete="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(formatPhoneBR(e.target.value))}
                        placeholder="(11) 99999-9999"
                        className="input-field font-mono-num font-normal"
                      />
                    </label>

                    <label className="field-label">
                      E-mail *
                      <input
                        required
                        type="email"
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="voce@email.com"
                        className="input-field font-normal"
                      />
                    </label>
                  </div>
                  <p className="-mt-2 text-[11px] text-[var(--text-muted)]">
                    O e-mail é usado para login alternativo e recuperação de senha.
                  </p>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-password" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Senha (4+ caracteres) *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        required
                        minLength={4}
                        maxLength={64}
                        type={showRegPwd ? "text" : "password"}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Crie sua senha de acesso"
                        className="input-field pr-10 font-normal"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPwd((v) => !v)}
                        aria-label={showRegPwd ? "Ocultar senha" : "Mostrar senha"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showRegPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={regPassword} />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-confirm-password" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Confirmar senha *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-confirm-password"
                        required
                        minLength={4}
                        maxLength={64}
                        type={showRegConfirmPwd ? "text" : "password"}
                        autoComplete="new-password"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Repita sua senha"
                        className={`input-field pr-10 font-normal ${
                          regPasswordsMismatch ? "border-[var(--accent-danger)]" : ""
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPwd((v) => !v)}
                        aria-label={showRegConfirmPwd ? "Ocultar confirmação" : "Mostrar confirmação"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showRegConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {regPasswordsMismatch && (
                      <p className="text-[11px] font-medium text-[var(--accent-danger)]">
                        As senhas não conferem.
                      </p>
                    )}
                  </div>

                  <label className="field-label">
                    Preferências / Observações (opcional)
                    <input
                      maxLength={300}
                      value={regNotes}
                      onChange={(e) => setRegNotes(e.target.value)}
                      placeholder="Ex.: Sem lactose, pão bem assado, interfone 12"
                      className="input-field font-normal"
                    />
                  </label>

                  {/* Collapsible optional initial address */}
                  <div className="rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/40">
                    <button
                      type="button"
                      onClick={() => setRegShowAddress((v) => !v)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <span className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                        Adicionar endereço de entrega agora (opcional)
                      </span>
                      {regShowAddress ? (
                        <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                      )}
                    </button>

                    {regShowAddress && (
                      <div className="space-y-3 border-t border-[var(--border-warm)] p-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {ADDRESS_LABELS.map((lbl) => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => setRegAddrLabel(lbl)}
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                                regAddrLabel === lbl
                                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                                  : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>

                        <div className="flex gap-2">
                          <input
                            value={regAddrZip}
                            onChange={(e) => setRegAddrZip(formatCep(e.target.value))}
                            placeholder="CEP (00000-000)"
                            className="input-field font-mono-num py-2 text-xs font-normal"
                          />
                          <button
                            type="button"
                            disabled={regCepLoading}
                            onClick={() =>
                              lookupCep(regAddrZip, setRegCepLoading, setRegCepMsg, (d) => {
                                if (d.street) setRegAddrStreet(d.street);
                                if (d.complement) setRegAddrComplement(d.complement);
                                const matched = matchZoneByNeighborhood(d.neighborhood, zones);
                                if (matched) setRegAddrNeighborhood(matched.name);
                              })
                            }
                            className="btn-secondary shrink-0 px-3 text-xs"
                          >
                            <Search className="h-3.5 w-3.5" />
                            {regCepLoading ? "Buscando..." : "Buscar CEP"}
                          </button>
                        </div>
                        {regCepMsg && (
                          <p className="text-[11px] text-[var(--text-secondary)]">{regCepMsg}</p>
                        )}

                        <div className="grid grid-cols-3 gap-2">
                          <input
                            value={regAddrStreet}
                            onChange={(e) => setRegAddrStreet(e.target.value)}
                            placeholder="Rua / Avenida"
                            className="input-field col-span-2 py-2 text-xs font-normal"
                          />
                          <input
                            value={regAddrNumber}
                            onChange={(e) => setRegAddrNumber(e.target.value)}
                            placeholder="Nº"
                            className="input-field py-2 text-xs font-normal"
                          />
                        </div>

                        <input
                          value={regAddrComplement}
                          onChange={(e) => setRegAddrComplement(e.target.value)}
                          placeholder="Complemento (apto, bloco)"
                          className="input-field py-2 text-xs font-normal"
                        />

                        <select
                          value={regAddrNeighborhood}
                          onChange={(e) => setRegAddrNeighborhood(e.target.value)}
                          className="input-field py-2 text-xs font-normal"
                        >
                          {zones.map((z) => (
                            <option key={z.id} value={z.name}>
                              {z.name} — entrega {formatBRL(z.fee)}
                            </option>
                          ))}
                        </select>

                        <input
                          value={regAddrReference}
                          onChange={(e) => setRegAddrReference(e.target.value)}
                          placeholder="Ponto de referência (opcional)"
                          className="input-field py-2 text-xs font-normal"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busy || regPasswordsMismatch}
                    className="btn-primary h-11 w-full text-sm"
                  >
                    {busy ? "Criando conta..." : "Criar conta e ganhar 5 pts"}
                  </button>
                </form>
              )}

              {/* PASSWORD RECOVERY FLOW */}
              {authMode === "recover" && recoverStep === 1 && (
                <form onSubmit={handleRequestRecovery} className="space-y-4">
                  <label className="field-label">
                    WhatsApp cadastrado *
                    <input
                      required
                      type="tel"
                      value={recoverPhone}
                      onChange={(e) => setRecoverPhone(formatPhoneBR(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="input-field font-mono-num font-normal"
                    />
                  </label>

                  <label className="field-label">
                    E-mail cadastrado *
                    <input
                      required
                      type="email"
                      value={recoverEmail}
                      onChange={(e) => setRecoverEmail(e.target.value)}
                      placeholder="voce@email.com"
                      className="input-field font-normal"
                    />
                  </label>

                  <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
                    <KeyRound className="h-4 w-4" />
                    {busy ? "Verificando..." : "Gerar código de verificação"}
                  </button>

                  {supportWhatsAppUrl && (
                    <a
                      href={supportWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary h-10 w-full text-xs"
                    >
                      <MessageCircle className="h-4 w-4 text-[var(--accent-success)]" />
                      Não lembra seu e-mail? Falar no WhatsApp da loja
                    </a>
                  )}
                </form>
              )}

              {authMode === "recover" && recoverStep === 2 && (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  {recoverDelivered || !recoverGeneratedCode ? (
                    <div className="space-y-1.5 rounded-lg border border-[var(--accent-success)]/30 bg-[var(--accent-success-soft)] p-3.5 text-xs text-[var(--text-secondary)]">
                      <p className="font-semibold text-[var(--accent-success)]">
                        Código enviado com sucesso! (válido por 10 min)
                      </p>
                      <p>
                        Enviamos um código de 6 dígitos para <strong>{recoverMaskedEmail}</strong> (e/ou seu WhatsApp cadastrado). Digite-o abaixo para criar sua nova senha.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-[var(--accent-warning)]/30 bg-[var(--accent-warning-soft)] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--accent-warning)]">
                          Código de verificação (válido por 10 min)
                        </p>
                        <button
                          type="button"
                          onClick={() => setRecoverCodeInput(recoverGeneratedCode)}
                          className="rounded border border-[var(--accent-warning)]/40 bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                        >
                          Usar código
                        </button>
                      </div>
                      <p className="font-mono-num text-center text-2xl font-bold tracking-[0.25em] text-[var(--text-primary)]">
                        {recoverGeneratedCode}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Confirmação vinculada ao e-mail <strong>{recoverMaskedEmail}</strong>. Sem servidor de e-mail/WhatsApp externo ativo, exibimos o código diretamente nesta etapa segura.
                      </p>
                    </div>
                  )}

                  <label className="field-label">
                    Código de verificação (6 dígitos) *
                    <input
                      required
                      inputMode="numeric"
                      maxLength={6}
                      value={recoverCodeInput}
                      onChange={(e) => setRecoverCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      className="input-field font-mono-num tracking-[0.2em] font-normal"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <label htmlFor="recover-new-pwd" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Nova senha *
                    </label>
                    <div className="relative">
                      <input
                        id="recover-new-pwd"
                        required
                        minLength={4}
                        maxLength={64}
                        type={showRecoverPwd ? "text" : "password"}
                        autoComplete="new-password"
                        value={recoverNewPwd}
                        onChange={(e) => setRecoverNewPwd(e.target.value)}
                        placeholder="Crie uma nova senha"
                        className="input-field pr-10 font-normal"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecoverPwd((v) => !v)}
                        aria-label={showRecoverPwd ? "Ocultar senha" : "Mostrar senha"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showRecoverPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={recoverNewPwd} />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="recover-confirm-pwd" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Confirmar nova senha *
                    </label>
                    <div className="relative">
                      <input
                        id="recover-confirm-pwd"
                        required
                        minLength={4}
                        maxLength={64}
                        type={showRecoverConfirmPwd ? "text" : "password"}
                        autoComplete="new-password"
                        value={recoverConfirmPwd}
                        onChange={(e) => setRecoverConfirmPwd(e.target.value)}
                        placeholder="Repita a nova senha"
                        className={`input-field pr-10 font-normal ${
                          recoverPasswordsMismatch ? "border-[var(--accent-danger)]" : ""
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecoverConfirmPwd((v) => !v)}
                        aria-label={showRecoverConfirmPwd ? "Ocultar confirmação" : "Mostrar confirmação"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showRecoverConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {recoverPasswordsMismatch && (
                      <p className="text-[11px] font-medium text-[var(--accent-danger)]">
                        As senhas não conferem.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={busy || recoverPasswordsMismatch}
                      className="btn-primary h-11 w-full text-sm"
                    >
                      {busy ? "Redefinindo..." : "Redefinir senha e entrar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoverStep(1);
                        setError(null);
                      }}
                      className="btn-secondary h-9 w-full text-xs"
                    >
                      Solicitar novo código
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        ) : (
          /* AUTHENTICATED CUSTOMER HUB */
          <div className="space-y-5">
            {error && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-[var(--accent-danger)]/25 bg-[var(--accent-danger-soft)] p-3 text-xs font-medium text-[var(--accent-danger)]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Fechar aviso"
                  className="shrink-0 opacity-80 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-[var(--accent-success)]/25 bg-[var(--accent-success-soft)] p-3 text-xs font-medium text-[var(--accent-success)]">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSuccessMsg(null)}
                  aria-label="Fechar aviso"
                  className="shrink-0 opacity-80 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Profile & Loyalty Summary Card */}
            <section className="surface-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] text-base font-bold text-[var(--accent-primary)]">
                    {getInitials(customer.name)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-display text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                        {customer.name}
                      </h1>
                      <span className={`badge ${TIER_BADGE_CLASSES[customer.loyaltyTier]}`}>
                        <Award className="h-3 w-3" />
                        Nível {LOYALTY_TIER_META[customer.loyaltyTier].label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                      <span className="font-mono-num">{customer.phone}</span>
                      {customer.email ? (
                        <span className="break-all">{customer.email}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab("dados")}
                          className="font-semibold text-[var(--accent-warning)] hover:underline"
                        >
                          Adicione um e-mail para ativar a recuperação de senha
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link href="/" className="btn-primary h-9 px-3.5 text-xs">
                    Fazer pedido
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary h-9 px-3 text-xs"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sair
                  </button>
                </div>
              </div>

              {/* 3 KPIs */}
              <div className="grid grid-cols-[0.7fr_1.45fr_0.85fr] gap-3 border-y border-[var(--border-warm)] py-4 sm:grid-cols-3 sm:gap-6">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Pedidos</p>
                  <p className="font-mono-num mt-0.5 whitespace-nowrap text-[17px] font-bold text-[var(--text-primary)] sm:text-xl">
                    {customer.visitsCount}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Total consumido</p>
                  <p className="font-mono-num mt-0.5 whitespace-nowrap text-[17px] font-bold text-[var(--text-primary)] sm:text-xl">
                    {formatBRL(customer.totalSpent)}
                  </p>
                </div>
                <div className="min-w-0 text-right sm:text-left">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Pontos</p>
                  <p className="font-mono-num mt-0.5 whitespace-nowrap text-[17px] font-bold text-[var(--accent-primary)] sm:text-xl">
                    {customer.loyaltyPoints} pts
                  </p>
                </div>
              </div>

              {/* Loyalty Progress Bars */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Resgate de {formatBRL(storeSettings.loyaltyRedeemValue)} OFF
                    </span>
                    <span
                      className={`font-mono-num font-semibold ${
                        canRedeem ? "text-[var(--accent-success)]" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {customer.loyaltyPoints}/{redeemTarget} pts
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${redeemPct}%`,
                        backgroundColor: canRedeem
                          ? "var(--accent-success)"
                          : "var(--accent-primary)",
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {canRedeem
                      ? `Você já pode resgatar ${formatBRL(storeSettings.loyaltyRedeemValue)} de desconto no próximo pedido.`
                      : `Faltam ${Math.max(0, redeemTarget - customer.loyaltyPoints)} ponto(s) para liberar ${formatBRL(storeSettings.loyaltyRedeemValue)} OFF.`}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Progresso do nível
                    </span>
                    <span className="font-mono-num font-semibold text-[var(--text-secondary)]">
                      {tierMeta?.nextAt !== null
                        ? `${customer.loyaltyPoints}/${tierMeta?.nextAt} pts`
                        : "Nível máximo"}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--brand-gold)] transition-all"
                      style={{ width: `${tierProgressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {tierMeta?.nextAt !== null
                      ? `Benefício atual: ${tierMeta?.perk}.`
                      : "Nível máximo atingido — benefícios exclusivos da casa."}
                  </p>
                </div>
              </div>
            </section>

            {/* Underlined Navigation Tabs */}
            <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-[var(--border-warm)]">
              {(
                [
                  { id: "pedidos", label: "Meus Pedidos", count: orders.length, icon: Package },
                  { id: "encomendas", label: "Encomendas", count: cakes.length, icon: CakeSlice },
                  { id: "enderecos", label: "Endereços", count: savedAddresses.length, icon: MapPin },
                  { id: "dados", label: "Meus Dados", count: null, icon: UserRound },
                  { id: "seguranca", label: "Segurança", count: null, icon: ShieldCheck },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "border-[var(--accent-primary)] font-semibold text-[var(--accent-primary)]"
                        : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                    {tab.count !== null && (
                      <span
                        className={`font-mono-num rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                          active
                            ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                            : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: MEUS PEDIDOS */}
            {activeTab === "pedidos" && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: "ALL", label: "Todos", count: orders.length },
                      { id: "ACTIVE", label: "Em andamento", count: activeOrdersCount },
                      { id: "DELIVERED", label: "Entregues", count: deliveredOrdersCount },
                    ] as const
                  ).map((chip) => {
                    const active = orderFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setOrderFilter(chip.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                            : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {chip.label}
                        <span
                          className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10px] ${
                            active ? "bg-white/20 text-white" : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                          }`}
                        >
                          {chip.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="surface-card flex flex-col items-center justify-center gap-3 p-10 text-center">
                    <Package className="h-8 w-8 text-[var(--text-muted)]" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {orders.length === 0
                          ? "Nenhum pedido vinculado ainda"
                          : "Nenhum pedido encontrado neste filtro"}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {orders.length === 0
                          ? "Faça seu primeiro pedido usando seu WhatsApp cadastrado para acumular pontos."
                          : "Alterne os filtros acima para ver todo o seu histórico."}
                      </p>
                    </div>
                    {orders.length === 0 && (
                      <Link href="/" className="btn-primary h-9 px-4 text-xs">
                        Explorar cardápio
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredOrders.map((o) => (
                      <article key={o.id} className="surface-card space-y-3 p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                                {o.code}
                              </span>
                              <span className="badge bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                                {channelLabel(o.channel)}
                              </span>
                              <span className={`badge ${orderStatusBadgeClass(o)}`}>
                                {orderStatusText(o)}
                              </span>
                            </div>
                            <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                              <Clock className="h-3.5 w-3.5" />
                              {formatDateTimeBR(o.createdAt)}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                              {formatBRL(o.total)}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {paymentMethodLabel(o.paymentMethod)}
                            </p>
                          </div>
                        </div>

                        <ul className="space-y-1.5 border-y border-[var(--border-warm)] py-3 text-xs">
                          {o.items.map((it) => (
                            <li key={it.id} className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-medium text-[var(--text-primary)]">
                                  <span className="font-mono-num">{it.qty}x</span> {it.productName}
                                </span>
                                {it.modifiers && it.modifiers.length > 0 && (
                                  <p className="text-[11px] text-[var(--text-muted)]">
                                    + {it.modifiers.map((m) => m.optionName).join(", ")}
                                  </p>
                                )}
                                {it.notes && (
                                  <p className="text-[11px] text-[var(--text-secondary)]">
                                    Obs.: {it.notes}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono-num text-[var(--text-secondary)]">
                                {formatBRL(it.totalPrice)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {o.deliveryAddress && (
                          <p className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            <span>
                              {o.deliveryAddress}
                              {o.deliveryNumber ? `, ${o.deliveryNumber}` : ""}
                              {o.deliveryComplement ? ` (${o.deliveryComplement})` : ""}
                              {o.deliveryNeighborhood ? ` — ${o.deliveryNeighborhood}` : ""}
                            </span>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {o.loyaltyPointsEarned > 0 && (
                              <span className="font-semibold text-[var(--accent-success)]">
                                +{o.loyaltyPointsEarned} pts acumulados
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {o.trackingToken && (
                              <Link
                                href={`/acompanhar/${o.code}?t=${o.trackingToken}`}
                                className="btn-secondary h-8 px-3 text-xs"
                              >
                                Acompanhar
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleReorder(o)}
                              className="btn-primary h-8 px-3 text-xs"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Pedir novamente
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: ENCOMENDAS */}
            {activeTab === "encomendas" && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Minhas Encomendas
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Bolos sob medida vinculados ao seu WhatsApp cadastrado.
                    </p>
                  </div>
                  <Link href="/encomendas" className="btn-primary h-9 px-4 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    Nova encomenda
                  </Link>
                </div>

                {cakes.length === 0 ? (
                  <div className="surface-card flex flex-col items-center justify-center gap-3 p-10 text-center">
                    <CakeSlice className="h-8 w-8 text-[var(--text-muted)]" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Nenhuma encomenda encontrada
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Monte seu bolo sob medida escolhendo massa, recheio, peso e data em poucos cliques.
                      </p>
                    </div>
                    <Link href="/encomendas" className="btn-primary h-9 px-4 text-xs">
                      Montar encomenda
                    </Link>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {cakes.map((c) => {
                      const balanceDue = calculateCakeBalanceDue(c.totalPrice, c.depositPaid);
                      const cakeWaLink = buildWhatsAppLink(
                        storeSettings.whatsapp,
                        `Olá! Gostaria de falar sobre minha encomenda ${c.code} (${c.title}, ${formatDateOnlyBR(c.deliveryDate)} às ${c.deliverySlot}).`,
                      );
                      return (
                        <article key={c.id} className="surface-card flex flex-col justify-between gap-3 p-4 sm:p-5">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono-num text-xs font-bold text-[var(--text-primary)]">
                                {c.code}
                              </span>
                              <span
                                className={`badge ${
                                  CAKE_STATUS_CLASSES[c.status] ?? "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                                }`}
                              >
                                {CAKE_STATUS_LABELS[c.status] ?? c.status}
                              </span>
                            </div>

                            <div>
                              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                                {c.title}
                              </h3>
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                <span className="font-mono-num">{c.weightKg} kg</span> · Massa: {c.flavor} · Recheio: {c.filling}
                              </p>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                                <Clock className="h-3.5 w-3.5" />
                                {formatDateOnlyBR(c.deliveryDate)} · {c.deliverySlot}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-3 border-t border-[var(--border-warm)] pt-3">
                            <div className="grid grid-cols-3 gap-2 text-xs">
                              <div>
                                <p className="text-[11px] text-[var(--text-muted)]">Total</p>
                                <p className="font-mono-num font-bold text-[var(--text-primary)]">
                                  {formatBRL(c.totalPrice)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-[var(--text-muted)]">Sinal pago</p>
                                <p className="font-mono-num font-semibold text-[var(--accent-success)]">
                                  {formatBRL(c.depositPaid)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-[var(--text-muted)]">Saldo</p>
                                <p className="font-mono-num font-semibold text-[var(--text-primary)]">
                                  {formatBRL(balanceDue)}
                                </p>
                              </div>
                            </div>

                            {cakeWaLink && (
                              <a
                                href={cakeWaLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-secondary h-8 w-full text-xs"
                              >
                                <MessageCircle className="h-3.5 w-3.5 text-[var(--accent-success)]" />
                                Falar sobre esta encomenda
                              </a>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: ENDERECOS */}
            {activeTab === "enderecos" && (
              <section className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
                <div className="space-y-3">
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Endereços salvos
                  </h2>

                  {savedAddresses.length === 0 ? (
                    <div className="surface-card flex flex-col items-center justify-center gap-2 p-8 text-center">
                      <MapPin className="h-7 w-7 text-[var(--text-muted)]" />
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Nenhum endereço cadastrado
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Adicione seu endereço ao lado para agilizar seus próximos pedidos.
                      </p>
                    </div>
                  ) : (
                    savedAddresses.map((a) => {
                      const matchedZone = zones.find(
                        (z) => z.id === a.zoneId || normalizeForMatch(z.name) === normalizeForMatch(a.neighborhood),
                      );
                      const isRowBusy = addrActionId === a.id;
                      return (
                        <article
                          key={a.id}
                          className={`surface-card space-y-3 p-4 ${
                            a.isDefault ? "border-[var(--accent-primary)]/40" : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[var(--text-primary)]">
                                  {a.label}
                                </span>
                                {a.isDefault && (
                                  <span className="badge bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                                    <Star className="h-3 w-3" />
                                    Principal
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[var(--text-primary)]">
                                {a.street}, {a.number}
                                {a.complement ? ` — ${a.complement}` : ""}
                              </p>
                              <p className="text-xs text-[var(--text-secondary)]">
                                {a.neighborhood}
                                {a.zipCode ? ` · CEP ${formatCep(a.zipCode)}` : ""}
                              </p>
                              {a.reference && (
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  Ref.: {a.reference}
                                </p>
                              )}
                              {matchedZone && (
                                <p className="font-mono-num text-[11px] font-medium text-[var(--text-secondary)]">
                                  Entrega: {formatBRL(matchedZone.fee)} · ~{matchedZone.etaMinutes} min
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleDeleteAddress(a.id)}
                              className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--accent-danger-soft)] hover:text-[var(--accent-danger)]"
                              aria-label={`Excluir endereço ${a.label}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          {!a.isDefault && (
                            <div className="border-t border-[var(--border-warm)] pt-2.5">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => handleSetDefaultAddress(a.id)}
                                className="btn-secondary h-8 px-3 text-xs"
                              >
                                <Star className="h-3.5 w-3.5" />
                                {isRowBusy ? "Atualizando..." : "Definir como principal"}
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>

                {/* Add address form */}
                <form onSubmit={handleAddAddress} className="surface-card space-y-3.5 p-5">
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Adicionar novo endereço
                  </h3>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Apelido
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ADDRESS_LABELS.map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setAddrLabel(lbl)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            addrLabel === lbl
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                              : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <input
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Ex.: Casa da mãe"
                      className="input-field py-2 text-xs font-normal"
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">CEP</span>
                    <div className="flex gap-2">
                      <input
                        value={addrZip}
                        onChange={(e) => setAddrZip(formatCep(e.target.value))}
                        placeholder="00000-000"
                        className="input-field font-mono-num py-2 text-xs font-normal"
                      />
                      <button
                        type="button"
                        disabled={addrCepLoading}
                        onClick={() =>
                          lookupCep(addrZip, setAddrCepLoading, setAddrCepMsg, (d) => {
                            if (d.street) setAddrStreet(d.street);
                            if (d.complement) setAddrComplement(d.complement);
                            const matched = matchZoneByNeighborhood(d.neighborhood, zones);
                            if (matched) setAddrNeighborhood(matched.name);
                          })
                        }
                        className="btn-secondary shrink-0 px-3 text-xs"
                      >
                        <Search className="h-3.5 w-3.5" />
                        {addrCepLoading ? "Buscando..." : "Buscar CEP"}
                      </button>
                    </div>
                    {addrCepMsg && (
                      <p className="text-[11px] text-[var(--text-secondary)]">{addrCepMsg}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="field-label col-span-2">
                      Rua / Avenida *
                      <input
                        required
                        minLength={3}
                        value={addrStreet}
                        onChange={(e) => setAddrStreet(e.target.value)}
                        placeholder="Nome da rua"
                        className="input-field py-2 text-xs font-normal"
                      />
                    </label>
                    <label className="field-label">
                      Número *
                      <input
                        required
                        value={addrNumber}
                        onChange={(e) => setAddrNumber(e.target.value)}
                        placeholder="123"
                        className="input-field py-2 text-xs font-normal"
                      />
                    </label>
                  </div>

                  <label className="field-label">
                    Complemento
                    <input
                      value={addrComplement}
                      onChange={(e) => setAddrComplement(e.target.value)}
                      placeholder="Apto, bloco, casa"
                      className="input-field py-2 text-xs font-normal"
                    />
                  </label>

                  <label className="field-label">
                    Bairro / Zona de entrega *
                    <select
                      value={addrNeighborhood}
                      onChange={(e) => setAddrNeighborhood(e.target.value)}
                      className="input-field py-2 text-xs font-normal"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.name}>
                          {z.name} — {formatBRL(z.fee)} (~{z.etaMinutes} min)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field-label">
                    Ponto de referência
                    <input
                      value={addrReference}
                      onChange={(e) => setAddrReference(e.target.value)}
                      placeholder="Ex.: Em frente à praça"
                      className="input-field py-2 text-xs font-normal"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={addrIsDefault}
                      onChange={(e) => setAddrIsDefault(e.target.checked)}
                      className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-primary)]"
                    />
                    Definir como endereço principal
                  </label>

                  <button type="submit" disabled={addrBusy} className="btn-primary h-10 w-full text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    {addrBusy ? "Salvando..." : "Salvar endereço"}
                  </button>
                </form>
              </section>
            )}

            {/* TAB 4: MEUS DADOS */}
            {activeTab === "dados" && (
              <section className="surface-card max-w-2xl space-y-5 p-5 sm:p-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Meus Dados
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Mantenha seu e-mail atualizado para facilitar o login e a recuperação de senha.
                  </p>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="field-label">
                      Nome completo *
                      <input
                        required
                        minLength={2}
                        maxLength={120}
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="input-field font-normal"
                      />
                    </label>

                    <label className="field-label">
                      WhatsApp cadastrado
                      <input
                        readOnly
                        disabled
                        value={customer.phone}
                        className="input-field font-mono-num cursor-not-allowed bg-[var(--bg-elevated)] font-normal text-[var(--text-muted)]"
                      />
                    </label>
                  </div>

                  <label className="field-label">
                    E-mail
                    <input
                      type="email"
                      maxLength={120}
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      placeholder="voce@email.com"
                      className="input-field font-normal"
                    />
                  </label>

                  <label className="field-label">
                    Item favorito
                    <input
                      maxLength={120}
                      value={profileFavorite}
                      onChange={(e) => setProfileFavorite(e.target.value)}
                      placeholder="Ex.: Croissant de manteiga, Cappuccino"
                      className="input-field font-normal"
                    />
                  </label>

                  <label className="field-label">
                    Preferências / Observações
                    <textarea
                      rows={3}
                      maxLength={300}
                      value={profileNotes}
                      onChange={(e) => setProfileNotes(e.target.value)}
                      placeholder="Ex.: Preferência por leite vegetal, evitar açúcar, alergias..."
                      className="input-field resize-none font-normal"
                    />
                  </label>

                  <div className="flex justify-end">
                    <button type="submit" disabled={profileBusy} className="btn-primary h-10 px-5 text-xs">
                      {profileBusy ? "Salvando..." : "Salvar alterações"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* TAB 5: SEGURANCA */}
            {activeTab === "seguranca" && (
              <section className="max-w-2xl space-y-4">
                <div
                  className={`flex items-start gap-3 rounded-lg border p-4 text-xs ${
                    customer.email
                      ? "border-[var(--accent-success)]/25 bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                      : "border-[var(--accent-warning)]/30 bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"
                  }`}
                >
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {customer.email
                        ? "Recuperação de senha ativa"
                        : "E-mail de recuperação pendente"}
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      {customer.email
                        ? `Seu e-mail ${customer.email} está pronto para validar recuperações de acesso.`
                        : "Cadastre um e-mail na aba Meus Dados para poder redefinir sua senha sozinho(a)."}
                    </p>
                    {!customer.email && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("dados")}
                        className="font-semibold text-[var(--accent-primary)] hover:underline"
                      >
                        Ir para Meus Dados
                      </button>
                    )}
                  </div>
                </div>

                <form onSubmit={handleChangePassword} className="surface-card space-y-4 p-5 sm:p-6">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Alterar senha
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Escolha uma senha diferente da atual com pelo menos 4 caracteres.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="sec-current-pwd" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Senha atual *
                    </label>
                    <div className="relative">
                      <input
                        id="sec-current-pwd"
                        required
                        type={showCurrentPwd ? "text" : "password"}
                        autoComplete="current-password"
                        value={currentPwd}
                        onChange={(e) => setCurrentPwd(e.target.value)}
                        placeholder="Digite sua senha atual"
                        className="input-field pr-10 font-normal"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPwd((v) => !v)}
                        aria-label={showCurrentPwd ? "Ocultar senha atual" : "Mostrar senha atual"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sec-new-pwd" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Nova senha *
                    </label>
                    <div className="relative">
                      <input
                        id="sec-new-pwd"
                        required
                        minLength={4}
                        maxLength={64}
                        type={showNewPwd ? "text" : "password"}
                        autoComplete="new-password"
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        placeholder="Crie a nova senha"
                        className="input-field pr-10 font-normal"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPwd((v) => !v)}
                        aria-label={showNewPwd ? "Ocultar nova senha" : "Mostrar nova senha"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={newPwd} />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="sec-confirm-pwd" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Confirmar nova senha *
                    </label>
                    <div className="relative">
                      <input
                        id="sec-confirm-pwd"
                        required
                        minLength={4}
                        maxLength={64}
                        type={showConfirmNewPwd ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmNewPwd}
                        onChange={(e) => setConfirmNewPwd(e.target.value)}
                        placeholder="Repita a nova senha"
                        className={`input-field pr-10 font-normal ${
                          changePasswordsMismatch ? "border-[var(--accent-danger)]" : ""
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPwd((v) => !v)}
                        aria-label={showConfirmNewPwd ? "Ocultar confirmação" : "Mostrar confirmação"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showConfirmNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {changePasswordsMismatch && (
                      <p className="text-[11px] font-medium text-[var(--accent-danger)]">
                        As senhas não conferem.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-warm)] pt-4">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="btn-secondary h-9 px-3.5 text-xs"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Encerrar sessão
                    </button>
                    <button
                      type="submit"
                      disabled={pwdBusy || changePasswordsMismatch}
                      className="btn-primary h-10 px-5 text-xs"
                    >
                      {pwdBusy ? "Atualizando..." : "Atualizar senha"}
                    </button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )}
      </div>
    </StorefrontShell>
  );
}
