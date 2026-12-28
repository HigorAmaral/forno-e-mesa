import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { signSessionPayload, verifySessionPayload } from "./crypto.ts";
import { hasAnyRole, isValidStaffRole } from "../../lib/rbac.ts";
import type { CustomerSessionDto, OperatorSessionDto, StaffRole } from "../../lib/types.ts";
import { prisma } from "../db/prisma.ts";

export const OPERATOR_COOKIE_NAME = "fm_operator_session";
export const CUSTOMER_COOKIE_NAME = "fm_customer_session";

interface OperatorTokenPayload extends OperatorSessionDto {
  exp: number;
}

interface CustomerTokenPayload extends CustomerSessionDto {
  exp: number;
}

export function getMasterOperatorPin(): string {
  return process.env.ERP_OPERATOR_PIN?.trim() || "2026";
}

export function buildSignedOperatorToken(
  session: OperatorSessionDto,
  ttlMs = 1000 * 60 * 60 * 12,
): string {
  return signSessionPayload<OperatorTokenPayload>({
    ...session,
    exp: Date.now() + ttlMs,
  });
}

export function parseSignedOperatorToken(
  token: string | null | undefined,
): OperatorTokenPayload | null {
  const payload = verifySessionPayload<OperatorTokenPayload>(token);
  if (!payload || !payload.role || !isValidStaffRole(payload.role) || !payload.name) {
    return null;
  }
  return payload;
}

export function buildSignedCustomerToken(
  session: CustomerSessionDto,
  ttlMs = 1000 * 60 * 60 * 24 * 30,
): string {
  return signSessionPayload<CustomerTokenPayload>({
    ...session,
    exp: Date.now() + ttlMs,
  });
}

export function parseSignedCustomerToken(
  token: string | null | undefined,
): CustomerTokenPayload | null {
  const payload = verifySessionPayload<CustomerTokenPayload>(token);
  if (!payload || !payload.customerId || !payload.phone) return null;
  return payload;
}

export async function getServerOperatorSession(): Promise<OperatorSessionDto | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(OPERATOR_COOKIE_NAME)?.value;
  if (!token) return null;

  const signed = parseSignedOperatorToken(token);
  if (!signed) return null;

  if (signed.userId > 0) {
    const dbUser = await prisma.staffUser.findUnique({
      where: { id: signed.userId },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    if (!dbUser || !dbUser.isActive || !isValidStaffRole(dbUser.role)) {
      return null;
    }
    return {
      userId: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
    };
  }

  return {
    userId: signed.userId,
    name: signed.name,
    email: signed.email,
    role: signed.role,
  };
}

export async function requireOperatorSession(
  allowedRoles?: StaffRole[],
): Promise<{ session: OperatorSessionDto; error: null } | { session: null; error: NextResponse }> {
  const session = await getServerOperatorSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Autenticação obrigatória para acessar esta rota." },
        { status: 401 },
      ),
    };
  }
  if (!hasAnyRole(session.role, allowedRoles)) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Acesso negado. Seu perfil não tem permissão para esta operação." },
        { status: 403 },
      ),
    };
  }
  return { session, error: null };
}

export async function getServerCustomerSession(): Promise<CustomerSessionDto | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
  const parsed = parseSignedCustomerToken(token);
  if (!parsed) return null;
  return {
    customerId: parsed.customerId,
    name: parsed.name,
    phone: parsed.phone,
  };
}

export async function recordAuditLog(params: {
  actorName: string;
  actorRole: string;
  action: string;
  entity?: string;
  entityId?: string | number | null;
  details?: string;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorName: params.actorName.slice(0, 80),
        actorRole: params.actorRole.slice(0, 30),
        action: params.action.slice(0, 120),
        entity: params.entity?.slice(0, 80) ?? null,
        entityId:
          params.entityId !== undefined && params.entityId !== null
            ? String(params.entityId).slice(0, 60)
            : null,
        details: params.details?.slice(0, 400) ?? null,
      },
    });
  } catch {
    // Non-blocking audit logging
  }
}
