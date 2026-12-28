import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { ensureSeeded } from "@/server/db/seed";
import { checkRateLimit, safeEqualString, verifySecret } from "@/server/auth/crypto";
import {
  buildSignedOperatorToken,
  getMasterOperatorPin,
  getServerOperatorSession,
  OPERATOR_COOKIE_NAME,
  recordAuditLog,
} from "@/server/auth/session";
import type { StaffRole } from "@/lib/types";

const OperatorLoginSchema = z.union([
  z.object({ pin: z.string().min(4).max(32) }),
  z.object({
    email: z.string().email().max(120),
    password: z.string().min(4).max(120),
  }),
]);

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "local";
}

export async function GET() {
  const session = await getServerOperatorSession();
  return NextResponse.json({ authenticated: session !== null, session });
}

export async function POST(request: Request) {
  try {
    const rl = checkRateLimit(`op-login:${clientIp(request)}`, 15, 5 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Muitas tentativas. Aguarde ${rl.retryAfterSec}s.` },
        { status: 429 },
      );
    }

    const body = await request.json();
    const parsed = OperatorLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Informe um PIN válido ou e-mail e senha." },
        { status: 400 },
      );
    }

    await ensureSeeded();

    let matched: { id: number; name: string; email: string; role: StaffRole } | null = null;

    if ("email" in parsed.data) {
      const user = await prisma.staffUser.findUnique({
        where: { email: parsed.data.email.trim().toLowerCase() },
      });
      if (user && user.isActive && verifySecret(parsed.data.password, user.passwordHash)) {
        matched = {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role as StaffRole,
        };
      }
    } else {
      const pin = parsed.data.pin.trim();
      const users = await prisma.staffUser.findMany({
        where: { isActive: true, pinHash: { not: null } },
        orderBy: { id: "asc" },
      });
      for (const u of users) {
        if (verifySecret(pin, u.pinHash)) {
          matched = { id: u.id, name: u.name, email: u.email, role: u.role as StaffRole };
          break;
        }
      }
      if (!matched && safeEqualString(pin, getMasterOperatorPin())) {
        matched = {
          id: 0,
          name: "Operador Master",
          email: "admin@fornoemesa.com",
          role: "ADMIN",
        };
      }
    }

    if (!matched) {
      return NextResponse.json(
        { error: "Credenciais ou PIN inválidos." },
        { status: 401 },
      );
    }

    if (matched.id > 0) {
      await prisma.staffUser
        .update({ where: { id: matched.id }, data: { lastLoginAt: new Date() } })
        .catch(() => null);
    }

    await recordAuditLog({
      actorName: matched.name,
      actorRole: matched.role,
      action: "LOGIN_OPERADOR",
      entity: "StaffUser",
      entityId: matched.id,
      details: `Acesso via ${"email" in parsed.data ? "e-mail/senha" : "PIN"}`,
    });

    const token = buildSignedOperatorToken({
      userId: matched.id,
      name: matched.name,
      email: matched.email,
      role: matched.role,
    });
    const isHttps = request.headers.get("x-forwarded-proto") === "https";

    const res = NextResponse.json({
      ok: true,
      session: { userId: matched.id, name: matched.name, email: matched.email, role: matched.role },
    });
    res.cookies.set(OPERATOR_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Erro ao autenticar operador." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const session = await getServerOperatorSession();
  if (session) {
    await recordAuditLog({
      actorName: session.name,
      actorRole: session.role,
      action: "LOGOUT_OPERADOR",
      entity: "StaffUser",
      entityId: session.userId,
    });
  }
  const isHttps = request.headers.get("x-forwarded-proto") === "https";
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OPERATOR_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  return res;
}
