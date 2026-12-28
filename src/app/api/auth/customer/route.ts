import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { ensureSeeded } from "@/server/db/seed";
import {
  checkRateLimit,
  hashSecret,
  signSessionPayload,
  verifySecret,
  verifySessionPayload,
} from "@/server/auth/crypto";
import {
  buildSignedCustomerToken,
  CUSTOMER_COOKIE_NAME,
  getServerCustomerSession,
  recordAuditLog,
} from "@/server/auth/session";
import { normalizePhone } from "@/lib/domain";
import { CustomerAddressSchema } from "@/lib/schemas";
import { getCustomerPortalData } from "@/server/services/customer.service";
import { sendRecoveryCode } from "@/server/services/notifications.service";

const CUSTOMER_RECOVERY_COOKIE_NAME = "fm_customer_recovery";

interface RecoveryTokenPayload {
  purpose: "customer_recovery";
  customerId: number;
  codeHash: string;
  exp: number;
}

const CustomerAuthSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("login"),
    identifier: z.string().trim().min(3).max(120).optional(),
    phone: z.string().trim().min(3).max(120).optional(),
    pin: z.string().min(4).max(64),
  }),
  z.object({
    action: z.literal("register"),
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(40),
    email: z.string().trim().email().max(120),
    pin: z.string().min(4).max(64),
    favoriteItem: z.string().trim().max(120).optional().or(z.literal("")),
    notes: z.string().trim().max(300).optional().or(z.literal("")),
    address: CustomerAddressSchema.optional(),
  }),
  z.object({
    action: z.literal("request_recovery"),
    phone: z.string().trim().min(8).max(40),
    email: z.string().trim().email().max(120),
  }),
  z.object({
    action: z.literal("reset_password"),
    code: z.string().trim().regex(/^\d{6}$/, "O código deve ter 6 dígitos."),
    newPin: z.string().min(4).max(64),
  }),
]);

const CustomerPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_profile"),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(120).optional().or(z.literal("")),
    favoriteItem: z.string().trim().max(120).optional().or(z.literal("")),
    notes: z.string().trim().max(300).optional().or(z.literal("")),
  }),
  z.object({
    action: z.literal("change_password"),
    currentPin: z.string().min(1).max(64),
    newPin: z.string().min(4).max(64),
  }),
]);

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

function setCustomerSessionCookie(
  res: NextResponse,
  customer: { id: number; name: string; phone: string },
  isHttps: boolean,
) {
  const token = buildSignedCustomerToken({
    customerId: customer.id,
    name: customer.name,
    phone: customer.phone,
  });
  res.cookies.set(CUSTOMER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

function clearRecoveryCookie(res: NextResponse, isHttps: boolean) {
  res.cookies.set(CUSTOMER_RECOVERY_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
}

export async function GET() {
  const session = await getServerCustomerSession();
  if (!session) {
    return NextResponse.json({
      authenticated: false,
      customer: null,
      orders: [],
      reservations: [],
      cakes: [],
    });
  }
  const data = await getCustomerPortalData(session.customerId);
  if (!data) {
    return NextResponse.json({
      authenticated: false,
      customer: null,
      orders: [],
      reservations: [],
      cakes: [],
    });
  }
  return NextResponse.json({ authenticated: true, ...data });
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const isHttps = request.headers.get("x-forwarded-proto") === "https";

    const body = await request.json();
    const parsed = CustomerAuthSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      const fallback =
        body?.action === "register"
          ? "Verifique os dados do cadastro (nome, WhatsApp, e-mail válido e senha com 4+ caracteres)."
          : body?.action === "request_recovery"
            ? "Informe um WhatsApp com DDD e um e-mail válido."
            : body?.action === "reset_password"
              ? "Informe o código de 6 dígitos e uma nova senha com 4+ caracteres."
              : "Verifique os dados informados (WhatsApp/e-mail e senha de 4+ caracteres).";
      return NextResponse.json({ error: firstIssue && firstIssue !== "Required" ? firstIssue : fallback }, { status: 400 });
    }

    await ensureSeeded();
    const data = parsed.data;

    if (data.action === "request_recovery") {
      const rl = checkRateLimit(`cust-recover:${ip}`, 6, 10 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `Muitas solicitações. Aguarde ${rl.retryAfterSec}s e tente novamente.` },
          { status: 429 },
        );
      }

      const normalized = normalizePhone(data.phone);
      if (normalized.length < 10) {
        return NextResponse.json({ error: "Informe um WhatsApp com DDD válido." }, { status: 400 });
      }

      const customer = await prisma.customerProfile.findUnique({
        where: { phoneNormalized: normalized },
      });
      if (!customer) {
        return NextResponse.json(
          { error: "Não encontramos uma conta com este WhatsApp e e-mail." },
          { status: 404 },
        );
      }
      if (!customer.email) {
        return NextResponse.json(
          {
            error:
              "Esta conta não tem e-mail cadastrado. Fale com nossa equipe no WhatsApp para redefinir seu acesso.",
          },
          { status: 400 },
        );
      }
      if (customer.email.trim().toLowerCase() !== data.email.trim().toLowerCase()) {
        return NextResponse.json(
          { error: "Não encontramos uma conta com este WhatsApp e e-mail." },
          { status: 404 },
        );
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const recoveryToken = signSessionPayload<RecoveryTokenPayload>({
        purpose: "customer_recovery",
        customerId: customer.id,
        codeHash: hashSecret(code),
        exp: Date.now() + 10 * 60 * 1000,
      });

      const delivery = await sendRecoveryCode({
        email: customer.email,
        phone: customer.phone,
        customerName: customer.name,
        code,
        expiresInMinutes: 10,
      });

      const res = NextResponse.json({
        ok: true,
        maskedEmail: maskEmail(customer.email),
        delivered: delivery.delivered,
        deliveryChannels: {
          email: delivery.emailSent,
          whatsapp: delivery.whatsappSent,
        },
        ...(delivery.delivered ? {} : { verificationCode: code }),
        expiresInMinutes: 10,
      });
      res.cookies.set(CUSTOMER_RECOVERY_COOKIE_NAME, recoveryToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 600,
      });
      return res;
    }

    if (data.action === "reset_password") {
      const rl = checkRateLimit(`cust-reset:${ip}`, 10, 10 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `Muitas tentativas. Aguarde ${rl.retryAfterSec}s e tente novamente.` },
          { status: 429 },
        );
      }

      const cookieStore = await cookies();
      const rawToken = cookieStore.get(CUSTOMER_RECOVERY_COOKIE_NAME)?.value;
      const payload = verifySessionPayload<Partial<RecoveryTokenPayload>>(rawToken);
      if (
        !payload ||
        payload.purpose !== "customer_recovery" ||
        !payload.customerId ||
        !payload.codeHash
      ) {
        return NextResponse.json(
          { error: "Código expirado ou sessão inválida. Solicite um novo código." },
          { status: 400 },
        );
      }
      if (!verifySecret(data.code, payload.codeHash)) {
        return NextResponse.json(
          { error: "Código de verificação incorreto." },
          { status: 400 },
        );
      }

      const customer = await prisma.customerProfile.findUnique({
        where: { id: payload.customerId },
      });
      if (!customer) {
        return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });
      }

      await prisma.customerProfile.update({
        where: { id: customer.id },
        data: { pinHash: hashSecret(data.newPin) },
      });

      await recordAuditLog({
        actorName: customer.name,
        actorRole: "CLIENTE",
        action: "REDEFINICAO_SENHA_CLIENTE",
        entity: "CustomerProfile",
        entityId: customer.id,
        details: `Redefinição via código (${customer.phone})`,
      });

      const portal = await getCustomerPortalData(customer.id);
      const res = NextResponse.json({ ok: true, authenticated: true, ...portal });
      setCustomerSessionCookie(res, customer, isHttps);
      clearRecoveryCookie(res, isHttps);
      return res;
    }

    const rl = checkRateLimit(`cust-login:${ip}`, 20, 5 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Aguarde ${rl.retryAfterSec}s e tente novamente.` },
        { status: 429 },
      );
    }

    let customer;

    if (data.action === "register") {
      const normalized = normalizePhone(data.phone);
      if (normalized.length < 10) {
        return NextResponse.json({ error: "Informe um WhatsApp com DDD válido." }, { status: 400 });
      }
      const cleanEmail = data.email.trim().toLowerCase();

      const existingPhone = await prisma.customerProfile.findUnique({
        where: { phoneNormalized: normalized },
        select: { id: true },
      });
      if (existingPhone) {
        return NextResponse.json(
          { error: "Já existe uma conta com este WhatsApp. Faça login ou recupere sua senha." },
          { status: 409 },
        );
      }

      const existingEmail = await prisma.customerProfile.findFirst({
        where: { email: { equals: cleanEmail, mode: "insensitive" } },
        select: { id: true },
      });
      if (existingEmail) {
        return NextResponse.json(
          { error: "Já existe uma conta cadastrada com este e-mail." },
          { status: 409 },
        );
      }

      customer = await prisma.$transaction(async (tx) => {
        const created = await tx.customerProfile.create({
          data: {
            name: data.name.trim(),
            phone: data.phone.trim(),
            phoneNormalized: normalized,
            email: cleanEmail,
            favoriteItem: data.favoriteItem?.trim() || null,
            notes: data.notes?.trim() || null,
            pinHash: hashSecret(data.pin),
            loyaltyPoints: 5,
          },
        });

        if (data.address) {
          await tx.customerAddress.create({
            data: {
              customerId: created.id,
              label: data.address.label.trim(),
              zipCode: data.address.zipCode?.trim() || null,
              street: data.address.street.trim(),
              number: data.address.number.trim(),
              complement: data.address.complement?.trim() || null,
              neighborhood: data.address.neighborhood.trim(),
              reference: data.address.reference?.trim() || null,
              zoneId: data.address.zoneId ?? null,
              isDefault: true,
            },
          });
        }

        return created;
      });
    } else {
      const rawId = (data.identifier || data.phone || "").trim();
      if (!rawId) {
        return NextResponse.json(
          { error: "Informe seu WhatsApp ou e-mail." },
          { status: 400 },
        );
      }

      if (rawId.includes("@")) {
        customer = await prisma.customerProfile.findFirst({
          where: { email: { equals: rawId, mode: "insensitive" } },
        });
      } else {
        const normalized = normalizePhone(rawId);
        if (normalized.length < 10) {
          return NextResponse.json(
            { error: "Informe um WhatsApp com DDD válido ou seu e-mail." },
            { status: 400 },
          );
        }
        customer = await prisma.customerProfile.findUnique({
          where: { phoneNormalized: normalized },
        });
      }

      if (!customer || !verifySecret(data.pin, customer.pinHash)) {
        return NextResponse.json(
          { error: "WhatsApp/e-mail ou senha incorretos." },
          { status: 401 },
        );
      }
    }

    const portal = await getCustomerPortalData(customer.id);
    const res = NextResponse.json({ ok: true, authenticated: true, ...portal });
    setCustomerSessionCookie(res, customer, isHttps);
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao acessar conta.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const session = await getServerCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Faça login para atualizar sua conta." }, { status: 401 });
  }

  try {
    const isHttps = request.headers.get("x-forwarded-proto") === "https";
    const body = await request.json();
    const parsed = CustomerPatchSchema.safeParse(body);
    if (!parsed.success) {
      const msg =
        body?.action === "change_password"
          ? "Informe a senha atual e uma nova senha com pelo menos 4 caracteres."
          : "Verifique os dados do perfil informados.";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const data = parsed.data;

    if (data.action === "update_profile") {
      const cleanEmail = data.email?.trim().toLowerCase() || null;
      if (cleanEmail) {
        const existingEmail = await prisma.customerProfile.findFirst({
          where: {
            email: { equals: cleanEmail, mode: "insensitive" },
            id: { not: session.customerId },
          },
          select: { id: true },
        });
        if (existingEmail) {
          return NextResponse.json(
            { error: "Este e-mail já está em uso por outra conta." },
            { status: 409 },
          );
        }
      }

      const updated = await prisma.customerProfile.update({
        where: { id: session.customerId },
        data: {
          name: data.name.trim(),
          email: cleanEmail,
          favoriteItem: data.favoriteItem?.trim() || null,
          notes: data.notes?.trim() || null,
        },
      });

      const portal = await getCustomerPortalData(updated.id);
      const res = NextResponse.json({ ok: true, customer: portal?.customer ?? null });
      setCustomerSessionCookie(res, updated, isHttps);
      return res;
    }

    const customer = await prisma.customerProfile.findUnique({
      where: { id: session.customerId },
    });
    if (!customer) {
      return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });
    }
    if (!verifySecret(data.currentPin, customer.pinHash)) {
      return NextResponse.json({ error: "Senha atual incorreta." }, { status: 401 });
    }
    if (data.currentPin === data.newPin) {
      return NextResponse.json(
        { error: "A nova senha deve ser diferente da senha atual." },
        { status: 400 },
      );
    }

    await prisma.customerProfile.update({
      where: { id: customer.id },
      data: { pinHash: hashSecret(data.newPin) },
    });

    await recordAuditLog({
      actorName: customer.name,
      actorRole: "CLIENTE",
      action: "ALTERACAO_SENHA_CLIENTE",
      entity: "CustomerProfile",
      entityId: customer.id,
      details: `Senha alterada pelo cliente (${customer.phone})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar dados.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const isHttps = request.headers.get("x-forwarded-proto") === "https";
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CUSTOMER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  clearRecoveryCookie(res, isHttps);
  return res;
}
