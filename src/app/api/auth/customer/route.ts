import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { ensureSeeded } from "@/server/db/seed";
import { checkRateLimit, hashSecret, verifySecret } from "@/server/auth/crypto";
import {
  buildSignedCustomerToken,
  CUSTOMER_COOKIE_NAME,
  getServerCustomerSession,
} from "@/server/auth/session";
import { normalizePhone } from "@/lib/domain";
import { getCustomerPortalData } from "@/server/services/customer.service";

const CustomerAuthSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("login"),
    phone: z.string().min(8).max(40),
    pin: z.string().min(4).max(16),
  }),
  z.object({
    action: z.literal("register"),
    name: z.string().min(2).max(120),
    phone: z.string().min(8).max(40),
    email: z.string().email().max(120).optional().or(z.literal("")),
    pin: z.string().min(4).max(16),
  }),
]);

export async function GET() {
  const session = await getServerCustomerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, customer: null, orders: [], reservations: [], cakes: [] });
  }
  const data = await getCustomerPortalData(session.customerId);
  if (!data) {
    return NextResponse.json({ authenticated: false, customer: null, orders: [], reservations: [], cakes: [] });
  }
  return NextResponse.json({ authenticated: true, ...data });
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`cust-login:${ip}`, 20, 5 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json({ error: `Aguarde ${rl.retryAfterSec}s e tente novamente.` }, { status: 429 });
    }

    const body = await request.json();
    const parsed = CustomerAuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Verifique os dados informados (telefone e PIN de 4+ dígitos)." }, { status: 400 });
    }

    await ensureSeeded();
    const normalized = normalizePhone(parsed.data.phone);
    if (normalized.length < 10) {
      return NextResponse.json({ error: "Informe um telefone com DDD válido." }, { status: 400 });
    }

    let customer = await prisma.customerProfile.findUnique({ where: { phoneNormalized: normalized } });

    if (parsed.data.action === "register") {
      if (customer) {
        return NextResponse.json(
          { error: "Já existe uma conta com este telefone. Faça login com seu PIN." },
          { status: 409 },
        );
      }
      customer = await prisma.customerProfile.create({
        data: {
          name: parsed.data.name.trim(),
          phone: parsed.data.phone.trim(),
          phoneNormalized: normalized,
          email: parsed.data.email?.trim() || null,
          pinHash: hashSecret(parsed.data.pin),
          loyaltyPoints: 5, // welcome bonus
        },
      });
    } else {
      if (!customer || !verifySecret(parsed.data.pin, customer.pinHash)) {
        return NextResponse.json({ error: "Telefone ou PIN incorretos." }, { status: 401 });
      }
    }

    const token = buildSignedCustomerToken({
      customerId: customer.id,
      name: customer.name,
      phone: customer.phone,
    });
    const isHttps = request.headers.get("x-forwarded-proto") === "https";
    const portal = await getCustomerPortalData(customer.id);

    const res = NextResponse.json({ ok: true, authenticated: true, ...portal });
    res.cookies.set(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao acessar conta.";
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
  return res;
}
