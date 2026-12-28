"use client";

import { useState } from "react";
import { Clock, Plus, QrCode, Save, Shield, Users } from "lucide-react";
import {
  buildPixBrCode,
  parseWeeklySchedule,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
  type WeeklySchedule,
} from "@/lib/domain";
import { ROLE_LABELS } from "@/lib/rbac";
import type { AuditLogDto, StaffUserDto, StoreSettingsDto } from "@/lib/types";

export function SettingsTeamClient({
  initialSettings,
  initialStaff,
  initialAuditLogs,
}: {
  initialSettings: StoreSettingsDto;
  initialStaff: StaffUserDto[];
  initialAuditLogs: AuditLogDto[];
}) {
  const [settings, setSettings] = useState<StoreSettingsDto>(initialSettings);
  const [schedule, setSchedule] = useState<WeeklySchedule>(() =>
    parseWeeklySchedule(initialSettings.businessHoursJson),
  );
  const [staff, setStaff] = useState<StaffUserDto[]>(initialStaff);
  const [newUser, setNewUser] = useState({ name: "", email: "", role: "CAIXA", password: "", pin: "" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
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
          defaultPrepMinutes: Number(settings.defaultPrepMinutes) || 18,
          dailyGoal: Number(settings.dailyGoal) || 2500,
          defaultServiceFeePct: Number(settings.defaultServiceFeePct) || 10,
          freeDeliveryAbove: Number(settings.freeDeliveryAbove) || 0,
        }),
      });
      if (res.ok) {
        const j = await res.json();
        setSettings(j.storeSettings);
        flash("Configurações da loja salvas com sucesso!");
      }
    } finally {
      setBusy(false);
    }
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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Configurações, PIX &amp; Equipe</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Dados comerciais, chave PIX real (BR Code EMVCo), horário semanal, permissões RBAC e auditoria.
        </p>
      </div>

      {toast && <div className="rounded-xl bg-[var(--accent-success-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent-success)]">{toast}</div>}

      <form onSubmit={saveSettings} className="space-y-6">
        <section className="surface-card space-y-4 p-6">
          <h2 className="font-display text-xl font-bold">Perfil da Loja &amp; Regras</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="field-label">Nome da Loja<input value={settings.storeName} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} className="input-field normal-case font-normal" /></label>
            <label className="field-label sm:col-span-2">Slogan<input value={settings.slogan} onChange={(e) => setSettings({ ...settings, slogan: e.target.value })} className="input-field normal-case font-normal" /></label>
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
          </div>
        </section>

        {/* PIX Settings */}
        <section className="surface-card space-y-4 p-6">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold">
            <QrCode className="h-5 w-5 text-[var(--accent-primary)]" /> Configuração PIX (BR Code EMVCo)
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="field-label">Tipo de Chave<select value={settings.pixKeyType} onChange={(e) => setSettings({ ...settings, pixKeyType: e.target.value })} className="input-field"><option value="EMAIL">E-mail</option><option value="CPF">CPF</option><option value="CNPJ">CNPJ</option><option value="PHONE">Telefone</option><option value="RANDOM">Aleatória</option></select></label>
            <label className="field-label">Chave PIX<input value={settings.pixKey} onChange={(e) => setSettings({ ...settings, pixKey: e.target.value })} className="input-field font-mono-num normal-case font-normal" /></label>
            <label className="field-label">Nome Recebedor<input value={settings.pixMerchantName} onChange={(e) => setSettings({ ...settings, pixMerchantName: e.target.value })} className="input-field uppercase" /></label>
            <label className="field-label">Cidade<input value={settings.pixMerchantCity} onChange={(e) => setSettings({ ...settings, pixMerchantCity: e.target.value })} className="input-field uppercase" /></label>
          </div>
          {pixPreview && (
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3">
              <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Pré-visualização BR Code (R$ 50,00)</p>
              <p className="font-mono-num mt-1 break-all text-[10px] text-[var(--text-secondary)]">{pixPreview}</p>
            </div>
          )}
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
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>PIN</th></tr></thead>
            <tbody>
              {staff.map((u) => (
                <tr key={u.id}>
                  <td className="font-bold">{u.name}</td>
                  <td className="text-xs">{u.email}</td>
                  <td><span className="badge bg-[var(--bg-elevated)]">{ROLE_LABELS[u.role]}</span></td>
                  <td className="text-xs">{u.hasPin ? "Configurado" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
