import { getOrCreateSettings } from "./serializers.ts";
import { DELIVERY_STATUS_LABELS, type DeliveryStatus } from "../../lib/domain/order-lifecycle.ts";

export interface NotificationProviderStatus {
  emailConfigured: boolean;
  emailProvider: "RESEND" | null;
  whatsappConfigured: boolean;
  whatsappProvider: "META_CLOUD" | "WEBHOOK" | null;
}

export function getNotificationProviderStatus(): NotificationProviderStatus {
  const emailConfigured = Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim(),
  );
  const metaConfigured = Boolean(
    process.env.WHATSAPP_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );
  const webhookConfigured = Boolean(process.env.WHATSAPP_WEBHOOK_URL?.trim());
  return {
    emailConfigured,
    emailProvider: emailConfigured ? "RESEND" : null,
    whatsappConfigured: metaConfigured || webhookConfigured,
    whatsappProvider: metaConfigured ? "META_CLOUD" : webhookConfigured ? "WEBHOOK" : null,
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function digitsOnly(phone: string): string {
  const d = phone.replace(/\D+/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  return d;
}

export async function sendEmailNotification(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from || !params.to.trim()) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to.trim()],
        subject: params.subject,
        text: params.text,
        html:
          params.html ??
          `<div style="font-family:Inter,Arial,sans-serif;line-height:1.5;color:#18181b">${escapeHtml(params.text).replaceAll("\n", "<br/>")}</div>`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendWhatsappNotification(params: {
  toPhone: string;
  message: string;
}): Promise<boolean> {
  const phone = digitsOnly(params.toPhone);
  if (phone.length < 12) return false;

  const metaToken = process.env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (metaToken && phoneNumberId) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${metaToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phone,
            type: "text",
            text: { body: params.message },
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const webhookToken = process.env.WHATSAPP_WEBHOOK_TOKEN?.trim();
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (webhookToken) {
        headers.Authorization = `Bearer ${webhookToken}`;
      }
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          phone,
          message: params.message,
          source: "forno-e-mesa",
        }),
        signal: AbortSignal.timeout(8000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  return false;
}

export async function sendRecoveryCode(params: {
  email: string;
  phone: string;
  customerName: string;
  code: string;
  expiresInMinutes: number;
}): Promise<{ emailSent: boolean; whatsappSent: boolean; delivered: boolean }> {
  const settings = await getOrCreateSettings();
  const subject = `${settings.storeName}: seu código de recuperação é ${params.code}`;
  const text = [
    `Olá, ${params.customerName}!`,
    ``,
    `Recebemos um pedido para redefinir a senha da sua conta em ${settings.storeName}.`,
    `Seu código de verificação é: ${params.code}`,
    `Ele expira em ${params.expiresInMinutes} minutos.`,
    ``,
    `Se não foi você, ignore esta mensagem.`,
  ].join("\n");

  const [emailSent, whatsappSent] = await Promise.all([
    settings.notifyEmail ? sendEmailNotification({ to: params.email, subject, text }) : Promise.resolve(false),
    settings.notifyWhatsapp
      ? sendWhatsappNotification({ toPhone: params.phone, message: text })
      : Promise.resolve(false),
  ]);

  return {
    emailSent,
    whatsappSent,
    delivered: emailSent || whatsappSent,
  };
}

const NOTIFIABLE_STATUSES: ReadonlySet<DeliveryStatus> = new Set([
  "CONFIRMADO",
  "PRONTO",
  "SAIU_ENTREGA",
  "ENTREGUE",
  "CANCELADO",
]);

/** Envia atualização de status de pedido sem jamais bloquear o fluxo operacional. */
export async function notifyOrderStatus(params: {
  orderCode: string;
  status: DeliveryStatus;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail?: string | null;
  courierName?: string | null;
  trackingUrl?: string | null;
}): Promise<void> {
  if (!NOTIFIABLE_STATUSES.has(params.status)) return;
  try {
    const settings = await getOrCreateSettings();
    const label = DELIVERY_STATUS_LABELS[params.status] ?? params.status;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
    const link = params.trackingUrl ? (baseUrl ? `${baseUrl}${params.trackingUrl}` : params.trackingUrl) : null;
    const lines = [
      `Olá${params.customerName ? `, ${params.customerName}` : ""}!`,
      `Atualização do seu pedido ${params.orderCode} em ${settings.storeName}: *${label}*.`,
    ];
    if (params.status === "SAIU_ENTREGA" && params.courierName) {
      lines.push(`Entregador: ${params.courierName}`);
    }
    if (link) {
      lines.push(`Acompanhe em tempo real: ${link}`);
    }
    const text = lines.join("\n");

    const tasks: Promise<boolean>[] = [];
    if (settings.notifyWhatsapp && params.customerPhone) {
      tasks.push(sendWhatsappNotification({ toPhone: params.customerPhone, message: text }));
    }
    if (settings.notifyEmail && params.customerEmail) {
      tasks.push(
        sendEmailNotification({
          to: params.customerEmail,
          subject: `${settings.storeName} · Pedido ${params.orderCode}: ${label}`,
          text,
        }),
      );
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  } catch {
    // Notificação nunca deve falhar o pedido
  }
}

export async function notifyCakeReady(params: {
  code: string;
  title: string;
  customerName: string;
  customerPhone: string;
  deliveryDate: string;
  deliverySlot: string;
}): Promise<void> {
  try {
    const settings = await getOrCreateSettings();
    if (!settings.notifyWhatsapp) return;
    const message = [
      `Olá, ${params.customerName}!`,
      `Sua encomenda *${params.code}* (${params.title}) em ${settings.storeName} está *PRONTA*!`,
      `Retirada/entrega prevista: ${params.deliveryDate} às ${params.deliverySlot}.`,
    ].join("\n");
    await sendWhatsappNotification({ toPhone: params.customerPhone, message });
  } catch {
    // Não bloqueia atualização da encomenda
  }
}
