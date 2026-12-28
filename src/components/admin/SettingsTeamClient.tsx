"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  CreditCard,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Shield,
  Users,
  Wifi,
} from "lucide-react";
import {
  buildPixBrCode,
  parseWeeklySchedule,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
  type WeeklySchedule,
} from "@/lib/domain";
import { ROLE_LABELS } from "@/lib/rbac";
import type {
  AuditLogDto,
  PaymentGatewayStatusDto,
  StaffUserDto,
  StoreSettingsDto,
} from "@/lib/types";
import type { NotificationProviderStatus } from "@/server/services/notifications.service";

interface SecurityWarning {
  id: number;
  name: string;
  role: string;
  defaultPassword: boolean;
  defaultPin: boolean;
}

export function SettingsTeamClient({
  initialSettings,
  initialStaff,
  initialAuditLogs,
  gatewayStatus,
  initialPixQrDataUrl,
  securityWarnings = [],
  notificationStatus,
}: {
  initialSettings: StoreSettingsDto;
  initialStaff: StaffUserDto[];
  initialAuditLogs: AuditLogDto[];
  gatewayStatus: PaymentGatewayStatusDto;
  initialPixQrDataUrl: string | null;
  securityWarnings?: SecurityWarning[];
  notificationStatus?: NotificationProviderStatus;
}) {
  const [settings, setSettings] = useState<StoreSettingsDto>(initialSettings);
  const [schedule, setSchedule] = useState<WeeklySchedule>(() =>
    parseWeeklySchedule(initialSettings.businessHoursJson),
  );
  const [staff, setStaff] = useState<StaffUserDto[]>(initialStaff);
  const [warnings, setWarnings] = useState<SecurityWarning[]>(securityWarnings);
  const [newUser, setNewUser] = useState({ name: "", email: "", role: "CAIXA", password: "", pin: "" });
  const [editStaffId, setEditStaffId] = useState<number | null>(null);
  const [editCreds, setEditCreds] = useState({ password: "", pin: "" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [pixQrUrl, setPixQrUrl] = useState<string | null>(initialPixQrDataUrl);
  const [qrBusy, setQrBusy] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("/api/webhooks/mercadopago");
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [gwTestBusy, setGwTestBusy] = useState(false);
  const [gwTestResult, setGwTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setWebhookUrl(`${window.location.origin}/api/webhooks/mercadopago`);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  let pixPreview = "";
  try {
    if (settings.pixKey.trim()) {
      pixPreview = buildPixBrCode({
        key: settings.pixKey,
        merchantName: settings.pixMerchantName,
        merchantCity: settings.pixMerchantCity,
        amount: 50,
        txid: "TESTE01",
      });
    }
  } catch {
    pixPreview = "";
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName: settings.storeName,
          slogan: settings.slogan,
          phone: settings.phone,
          whatsapp: settings.whatsapp,
          email: settings.email,
          address: settings.address,
          city: settings.city,
          state: settings.state,
          zipCode: settings.zipCode,
          logoUrl: settings.logoUrl?.trim() || null,
          pixKey: settings.pixKey,
          pixKeyType: settings.pixKeyType,
          pixMerchantName: settings.pixMerchantName,
          pixMerchantCity: settings.pixMerchantCity,
          openingHoursText: settings.openingHoursText,
          businessHoursJson: JSON.stringify(schedule),
          isDeliveryOpen: settings.isDeliveryOpen,
          isPickupOpen: settings.isPickupOpen,
          closedMessage: settings.closedMessage,
          autoAcceptOrders: settings.autoAcceptOrders,
          cnpj: settings.cnpj?.trim() || null,
          enforceSchedule: settings.enforceSchedule,
          autoPrintOrders: settings.autoPrintOrders,
          printBridgeUrl: settings.printBridgeUrl?.trim() || null,
          notifyEmail: settings.notifyEmail,
          notifyWhatsapp: settings.notifyWhatsapp,
          promoBannerActive: settings.promoBannerActive,
          promoBannerText: settings.promoBannerText?.trim() || null,
          fiscalProvider: settings.fiscalProvider,
          fiscalEnvironment: settings.fiscalEnvironment,
          defaultPrepMinutes: Number(settings.defaultPrepMinutes) || 18,
          dailyGoal: Number(settings.dailyGoal) || 2500,
          defaultServiceFeePct: Number(settings.defaultServiceFeePct) || 0,
          creditCardFeePct: Number(settings.creditCardFeePct) || 0,
          debitCardFeePct: Number(settings.debitCardFeePct) || 0,
          freeDeliveryAbove: Number(settings.freeDeliveryAbove) || 0,
        }),
      });
      if (res.ok) {
        const j = await res.json();
        setSettings(j.storeSettings);
        flash("Configurações da loja e pagamentos salvas com sucesso!");
      }
    } finally {
      setBusy(false);
    }
  }

  async function refreshTestQr() {
    setQrBusy(true);
    try {
      const res = await fetch("/api/admin/payments/pix-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 50, txid: "TESTE01", description: "Teste PIX" }),
      });
      if (res.ok) {
        const j = await res.json();
        setPixQrUrl(j.qrDataUrl ?? null);
        flash("QR Code de teste atualizado (com a chave salva).");
      }
    } finally {
      setQrBusy(false);
    }
  }

  async function runGatewayTest() {
    setGwTestBusy(true);
    setGwTestResult(null);
    try {
      const res = await fetch("/api/admin/payments/test-gateway", { method: "POST" });
      const j = await res.json();
      if (j.ok) {
        setGwTestResult({
          ok: true,
          text: `Conectado (${j.mode}): ${j.accountName ?? j.email ?? "Conta verificada"} · ${j.siteId ?? "MLB"}`,
        });
      } else {
        setGwTestResult({
          ok: false,
          text: j.error ?? "Não foi possível validar o token Mercado Pago.",
        });
      }
    } catch {
      setGwTestResult({ ok: false, text: "Erro ao testar conexão com Mercado Pago." });
    } finally {
      setGwTestBusy(false);
    }
  }

  function copyWebhook() {
    void navigator.clipboard?.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2500);
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        password: newUser.password,
        pin: newUser.pin || undefined,
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setStaff([...staff, j.staffUser]);
      setNewUser({ name: "", email: "", role: "CAIXA", password: "", pin: "" });
      flash("Colaborador adicionado!");
    }
  }

  async function saveStaffCreds(userId: number) {
    if (!editCreds.password && !editCreds.pin) return;
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: userId,
        ...(editCreds.password.length >= 4 ? { password: editCreds.password } : {}),
        ...(editCreds.pin.length >= 4 ? { pin: editCreds.pin } : {}),
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setStaff(staff.map((u) => (u.id === userId ? j.staffUser : u)));
      setWarnings((prev) =>
        prev
          .map((w) =>
            w.id !== userId
              ? w
              : {
                  ...w,
                  defaultPassword: editCreds.password.length >= 4 ? false : w.defaultPassword,
                  defaultPin: editCreds.pin.length >= 4 ? false : w.defaultPin,
                },
          )
          .filter((w) => w.defaultPassword || w.defaultPin),
      );
      setEditStaffId(null);
      setEditCreds({ password: "", pin: "" });
      flash("Credenciais do colaborador atualizadas!");
    } else {
      const j = await res.json().catch(() => ({}));
      flash(j.error ?? "Erro ao atualizar credenciais.");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Configurações, Pagamentos &amp; Equipe</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Dados comerciais, PIX Direto (Banco Central), taxas de cartão, gateway Mercado Pago, permissões RBAC e auditoria.
        </p>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-xl border border-[var(--accent-danger)]/40 bg-[var(--accent-danger-soft)] px-4 py-3 text-xs text-[var(--accent-danger)]">
          <p className="font-bold">Alerta de segurança: credenciais padrão detectadas</p>
          <p className="mt-1">
            Troque a senha e o PIN antes de colocar em produção:{" "}
            <strong>
              {warnings
                .map(
                  (w) =>
                    `${w.name} (${[w.defaultPassword ? "senha" : "", w.defaultPin ? "PIN" : ""].filter(Boolean).join(" e ")})`,
                )
                .join(", ")}
            </strong>
            . Use o botão &ldquo;Trocar senha/PIN&rdquo; na seção Equipe abaixo.
          </p>
        </div>
      )}

      {notificationStatus && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`badge ${notificationStatus.emailConfigured ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]" : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"}`}
          >
            E-mail: {notificationStatus.emailConfigured ? `Ativo (${notificationStatus.emailProvider})` : "Não configurado (RESEND_API_KEY)"}
          </span>
          <span
            className={`badge ${notificationStatus.whatsappConfigured ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]" : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"}`}
          >
            WhatsApp: {notificationStatus.whatsappConfigured ? `Ativo (${notificationStatus.whatsappProvider})` : "Não configurado"}
          </span>
        </div>
      )}

      {toast && (
        <div className="rounded-xl bg-[var(--accent-success-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent-success)]">
          {toast}
        </div>
      )}

      <form onSubmit={saveSettings} className="space-y-6">
        <section className="surface-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Perfil da Loja &amp; Regras</h2>
            <div className="flex items-center gap-2.5 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 px-3 py-1.5">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-[#ca3225] shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={settings.logoUrl?.trim() || "/images/brand/logo-forno-e-mesa.png"}
                  alt={`Logo ${settings.storeName}`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="text-[11px]">
                <p className="font-semibold text-[var(--text-primary)]">Logo oficial ativa</p>
                <p className="text-[var(--text-muted)]">Exibida no site, favicon e placas QR</p>
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="field-label">Nome da Loja<input value={settings.storeName} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label sm:col-span-2">Slogan<input value={settings.slogan} onChange={(e) => setSettings({ ...settings, slogan: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label sm:col-span-2 lg:col-span-3">URL da Logo (opcional — deixe em branco para usar a logo oficial)<input value={settings.logoUrl ?? ""} onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value || null })} placeholder="/images/brand/logo-forno-e-mesa.png" className="input-field normal-case font-normal" /></label>
            <label className="field-label">Telefone<input value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="input-field font-mono-num" /></label>
            <label className="field-label">WhatsApp (55+DDD+Nº)<input value={settings.whatsapp} onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })} className="input-field font-mono-num" /></label>
            <label className="field-label">E-mail<input type="email" value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label sm:col-span-2">Endereço<input value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label">Horário Resumido<input value={settings.openingHoursText} onChange={(e) => setSettings({ ...settings, openingHoursText: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label">Meta Diária (R$)<input type="number" value={settings.dailyGoal} onChange={(e) => setSettings({ ...settings, dailyGoal: Number(e.target.value) })} className="input-field font-mono-num" /></label>
            <label className="field-label">Frete Grátis Acima (R$)<input type="number" value={settings.freeDeliveryAbove} onChange={(e) => setSettings({ ...settings, freeDeliveryAbove: Number(e.target.value) })} className="input-field font-mono-num" /></label>
            <label className="field-label">Preparo Padrão (min)<input type="number" value={settings.defaultPrepMinutes} onChange={(e) => setSettings({ ...settings, defaultPrepMinutes: Number(e.target.value) })} className="input-field font-mono-num" /></label>
          </div>
          <div className="flex flex-wrap gap-6 pt-2 text-xs font-bold">
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.isDeliveryOpen} onChange={(e) => setSettings({ ...settings, isDeliveryOpen: e.target.checked })} /> Delivery Aberto</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.isPickupOpen} onChange={(e) => setSettings({ ...settings, isPickupOpen: e.target.checked })} /> Retirada Aberta</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.autoAcceptOrders} onChange={(e) => setSettings({ ...settings, autoAcceptOrders: e.target.checked })} /> Aceitar pedidos automaticamente</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.enforceSchedule} onChange={(e) => setSettings({ ...settings, enforceSchedule: e.target.checked })} /> Bloquear pedidos fora do horário de funcionamento</label>
          </div>
        </section>

        {/* Operação: impressão, notificações, vitrine e fiscal */}
        <section className="surface-card space-y-4 p-6">
          <h2 className="font-display text-xl font-bold">Impressão, Avisos, Vitrine &amp; Fiscal</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="field-label">CNPJ<input value={settings.cnpj ?? ""} onChange={(e) => setSettings({ ...settings, cnpj: e.target.value })} className="input-field font-mono-num" placeholder="00.000.000/0000-00" /></label>
            <label className="field-label">Provedor fiscal (NFC-e)<select value={settings.fiscalProvider} onChange={(e) => setSettings({ ...settings, fiscalProvider: e.target.value })} className="input-field"><option value="NENHUM">Nenhum (desativado)</option><option value="FOCUS_NFE">Focus NFe</option><option value="NUVEM_FISCAL">Nuvem Fiscal</option></select></label>
            <label className="field-label">Ambiente fiscal<select value={settings.fiscalEnvironment} onChange={(e) => setSettings({ ...settings, fiscalEnvironment: e.target.value })} className="input-field"><option value="HOMOLOGACAO">Homologação (testes)</option><option value="PRODUCAO">Produção</option></select></label>
            <label className="field-label sm:col-span-2">Ponte de impressão térmica (URL opcional, ex.: http://localhost:9100/print)<input value={settings.printBridgeUrl ?? ""} onChange={(e) => setSettings({ ...settings, printBridgeUrl: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label sm:col-span-2 lg:col-span-3">Faixa promocional na vitrine (ex.: Combo do dia: Café + Croissant por R$ 19,90)<input value={settings.promoBannerText ?? ""} maxLength={160} onChange={(e) => setSettings({ ...settings, promoBannerText: e.target.value })} className="input-field normal-case font-normal" /></label>
          </div>
          <div className="flex flex-wrap gap-6 text-xs font-bold">
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.autoPrintOrders} onChange={(e) => setSettings({ ...settings, autoPrintOrders: e.target.checked })} /> Imprimir comanda automaticamente em novos pedidos</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.notifyEmail} onChange={(e) => setSettings({ ...settings, notifyEmail: e.target.checked })} /> Avisar cliente por e-mail</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.notifyWhatsapp} onChange={(e) => setSettings({ ...settings, notifyWhatsapp: e.target.checked })} /> Avisar cliente por WhatsApp</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.promoBannerActive} onChange={(e) => setSettings({ ...settings, promoBannerActive: e.target.checked })} /> Exibir faixa promocional</label>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">E-mail/WhatsApp/NFC-e exigem credenciais nas variáveis de ambiente (veja .env.example). Sem elas, o sistema segue funcionando normalmente.</p>
        </section>

        {/* Payments, PIX & Mercado Pago */}
        <section className="surface-card space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display flex items-center gap-2 text-xl font-bold">
              <QrCode className="h-5 w-5 text-[var(--accent-primary)]" /> Pagamentos, PIX &amp; Gateway Mercado Pago
            </h2>
            <span
              className={`badge ${
                gatewayStatus.configured
                  ? gatewayStatus.mode === "PRODUCTION"
                    ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                    : "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"
                  : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              }`}
            >
              {gatewayStatus.configured
                ? gatewayStatus.mode === "PRODUCTION"
                  ? "Conectado Produção"
                  : "Conectado Sandbox"
                : "Modo PIX Direto — Sem Gateway"}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="field-label">Tipo de Chave PIX<select value={settings.pixKeyType} onChange={(e) => setSettings({ ...settings, pixKeyType: e.target.value })} className="input-field"><option value="EMAIL">E-mail</option><option value="CPF">CPF</option><option value="CNPJ">CNPJ</option><option value="PHONE">Telefone</option><option value="RANDOM">Aleatória</option></select></label>
            <label className="field-label">Chave PIX<input value={settings.pixKey} onChange={(e) => setSettings({ ...settings, pixKey: e.target.value })} className="input-field font-mono-num normal-case font-normal" /></label>
            <label className="field-label">Nome Recebedor<input value={settings.pixMerchantName} onChange={(e) => setSettings({ ...settings, pixMerchantName: e.target.value })} className="input-field uppercase" /></label>
            <label className="field-label">Cidade<input value={settings.pixMerchantCity} onChange={(e) => setSettings({ ...settings, pixMerchantCity: e.target.value })} className="input-field uppercase" /></label>
          </div>

          {/* Card & Service Fees */}
          <div className="grid gap-4 border-t border-[var(--border-warm)] pt-4 sm:grid-cols-3">
            <label className="field-label">
              <span className="flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" /> Taxa Cartão Crédito (%)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="15"
                value={settings.creditCardFeePct}
                onChange={(e) => setSettings({ ...settings, creditCardFeePct: Number(e.target.value) })}
                className="input-field font-mono-num"
              />
            </label>
            <label className="field-label">
              <span className="flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" /> Taxa Cartão Débito (%)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="15"
                value={settings.debitCardFeePct}
                onChange={(e) => setSettings({ ...settings, debitCardFeePct: Number(e.target.value) })}
                className="input-field font-mono-num"
              />
            </label>
            <label className="field-label">
              Taxa Serviço Mesa (%)
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                value={settings.defaultServiceFeePct}
                onChange={(e) => setSettings({ ...settings, defaultServiceFeePct: Number(e.target.value) })}
                className="input-field font-mono-num"
              />
            </label>
          </div>

          {/* Live PIX QR Visual Preview */}
          <div className="flex flex-col gap-4 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-4 sm:flex-row sm:items-center">
            {pixQrUrl && (
              <div className="mx-auto shrink-0 rounded-lg border border-[var(--border-warm)] bg-white p-2.5 sm:mx-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pixQrUrl} alt="Pré-visualização QR Code PIX R$ 50,00" className="h-32 w-32" />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Pré-visualização BR Code EMVCo (R$ 50,00)
                </p>
                <button
                  type="button"
                  disabled={qrBusy}
                  onClick={refreshTestQr}
                  className="btn-secondary h-8 px-3 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${qrBusy ? "animate-spin" : ""}`} />
                  Atualizar QR de teste
                </button>
              </div>
              <p className="font-mono break-all text-[10px] text-[var(--text-secondary)]">
                {pixPreview || "Preencha uma chave PIX válida acima para gerar o BR Code."}
              </p>
            </div>
          </div>

          {/* Mercado Pago Gateway Box */}
          <div className="space-y-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Gateway Mercado Pago (PIX Automático + Cartão Online)
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Sem token configurado, o sistema opera imediatamente com PIX Direto (taxa 0%) e pagamento na entrega/retirada.
                </p>
              </div>
              <button
                type="button"
                disabled={gwTestBusy}
                onClick={runGatewayTest}
                className="btn-secondary h-9 px-3.5 text-xs"
              >
                <Wifi className="h-3.5 w-3.5" />
                {gwTestBusy ? "Testando..." : "Testar Conexão"}
              </button>
            </div>

            {gwTestResult && (
              <p
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  gwTestResult.ok
                    ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                    : "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"
                }`}
              >
                {gwTestResult.text}
              </p>
            )}

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                URL do Webhook (cadastre no painel de Desenvolvedores do Mercado Pago)
              </p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={webhookUrl}
                  className="input-field font-mono-num bg-[var(--bg-elevated)] py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={copyWebhook}
                  className="btn-secondary shrink-0 px-3 text-xs"
                >
                  {copiedWebhook ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedWebhook ? "Copiado" : "Copiar"}
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-[var(--bg-elevated)]/70 p-3 text-[11px] text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Como ativar aprovação automática e cartão online:
              </p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>
                  Adicione <code className="font-mono">MERCADO_PAGO_ACCESS_TOKEN</code> nas variáveis de ambiente da Vercel (ou <code className="font-mono">.env</code> local).
                </li>
                <li>
                  (Recomendado) Adicione <code className="font-mono">MERCADO_PAGO_WEBHOOK_SECRET</code> para validar a assinatura HMAC das notificações.
                </li>
                <li>
                  Configure a URL de webhook acima no Mercado Pago marcando o evento <strong>Pagamentos (payment)</strong> e faça um redeploy.
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* Weekly schedule */}
        <section className="surface-card space-y-3 p-6">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold">
            <Clock className="h-5 w-5 text-[var(--accent-primary)]" /> Horário Semanal
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {WEEKDAY_ORDER.map((dayKey) => {
              const day = schedule[dayKey];
              return (
                <div key={dayKey} className="space-y-2 rounded-xl border border-[var(--border-warm)] p-3 text-xs">
                  <label className="flex items-center justify-between font-bold">
                    {WEEKDAY_LABELS[dayKey]}
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      onChange={(e) => setSchedule({ ...schedule, [dayKey]: { ...day, enabled: e.target.checked } })}
                    />
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input type="time" disabled={!day.enabled} value={day.open} onChange={(e) => setSchedule({ ...schedule, [dayKey]: { ...day, open: e.target.value } })} className="input-field font-mono-num py-1 text-xs" />
                    <span>–</span>
                    <input type="time" disabled={!day.enabled} value={day.close} onChange={(e) => setSchedule({ ...schedule, [dayKey]: { ...day, close: e.target.value } })} className="input-field font-mono-num py-1 text-xs" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <button type="submit" disabled={busy} className="btn-primary h-11 px-6 text-sm">
          <Save className="h-4 w-4" />
          {busy ? "Salvando..." : "Salvar Todas as Configurações"}
        </button>
      </form>

      {/* Team & RBAC */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card overflow-x-auto lg:col-span-7">
          <div className="border-b border-[var(--border-warm)] px-4 py-3">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold">
              <Users className="h-4 w-4 text-[var(--accent-primary)]" /> Equipe &amp; Permissões
            </h2>
          </div>
          <table className="data-table">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>PIN</th><th></th></tr></thead>
            <tbody>
              {staff.map((u) => {
                const warn = warnings.find((w) => w.id === u.id);
                return (
                  <tr key={u.id}>
                    <td className="font-bold">
                      {u.name}
                      {warn && (
                        <span className="ml-2 inline-block rounded bg-[var(--accent-danger-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-danger)]">
                          Padrão
                        </span>
                      )}
                    </td>
                    <td className="text-xs">{u.email}</td>
                    <td><span className="badge bg-[var(--bg-elevated)]">{ROLE_LABELS[u.role]}</span></td>
                    <td className="text-xs">{u.hasPin ? "Configurado" : "—"}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditStaffId(editStaffId === u.id ? null : u.id);
                          setEditCreds({ password: "", pin: "" });
                        }}
                        className="btn-secondary h-7 px-2 text-[11px] whitespace-nowrap"
                      >
                        {editStaffId === u.id ? "Cancelar" : "Trocar senha/PIN"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {editStaffId !== null && (
            <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-4">
              <label className="field-label flex-1 min-w-[140px]">
                Nova senha (opcional)
                <input
                  type="password"
                  minLength={4}
                  value={editCreds.password}
                  onChange={(e) => setEditCreds({ ...editCreds, password: e.target.value })}
                  placeholder="Mín. 4 caracteres"
                  className="input-field py-1.5 text-xs"
                />
              </label>
              <label className="field-label w-36">
                Novo PIN (opcional)
                <input
                  type="password"
                  minLength={4}
                  value={editCreds.pin}
                  onChange={(e) => setEditCreds({ ...editCreds, pin: e.target.value })}
                  placeholder="4+ dígitos"
                  className="input-field font-mono-num py-1.5 text-xs"
                />
              </label>
              <button
                type="button"
                onClick={() => void saveStaffCreds(editStaffId)}
                className="btn-primary h-9 px-4 text-xs"
              >
                Salvar
              </button>
            </div>
          )}
        </div>

        <form onSubmit={addStaff} className="surface-card space-y-3 p-5 lg:col-span-5">
          <h3 className="font-display text-lg font-bold">Novo Colaborador</h3>
          <input required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} placeholder="Nome" className="input-field py-2 text-xs" />
          <input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} placeholder="E-mail" className="input-field py-2 text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="input-field py-2 text-xs">
              <option value="ADMIN">Admin</option>
              <option value="GERENTE">Gerente</option>
              <option value="CAIXA">Caixa</option>
              <option value="GARCOM">Garçom</option>
              <option value="COZINHA">Cozinha</option>
            </select>
            <input type="password" value={newUser.pin} onChange={(e) => setNewUser({ ...newUser, pin: e.target.value })} placeholder="PIN (opcional)" className="input-field font-mono-num py-2 text-xs" />
          </div>
          <input type="password" required minLength={4} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} placeholder="Senha inicial" className="input-field py-2 text-xs" />
          <button type="submit" className="btn-primary h-10 w-full text-xs"><Plus className="h-4 w-4" /> Adicionar Membro</button>
        </form>
      </div>

      {/* Audit Log */}
      <section className="surface-card overflow-x-auto">
        <div className="border-b border-[var(--border-warm)] px-4 py-3">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold">
            <Shield className="h-4 w-4 text-[var(--accent-primary)]" /> Log de Auditoria Recente
          </h2>
        </div>
        <table className="data-table">
          <thead><tr><th>Data</th><th>Operador</th><th>Ação</th><th>Detalhes</th></tr></thead>
          <tbody>
            {initialAuditLogs.slice(0, 20).map((log) => (
              <tr key={log.id} className="text-xs">
                <td className="font-mono-num whitespace-nowrap">{new Date(log.createdAt).toLocaleString("pt-BR")}</td>
                <td><strong>{log.actorName}</strong> ({log.actorRole})</td>
                <td className="font-mono-num font-bold">{log.action}</td>
                <td className="text-[var(--text-secondary)]">{log.details ?? log.entityId ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
