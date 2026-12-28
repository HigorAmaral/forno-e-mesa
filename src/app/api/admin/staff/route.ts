import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { StaffUserCreateSchema, StaffUserUpdateSchema } from "@/lib/schemas";
import { hashSecret } from "@/server/auth/crypto";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { listAuditLogsAdmin, listStaffUsersAdmin } from "@/server/services/admin.service";
import { serializeStaffUser } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  const [staffUsers, auditLogs] = await Promise.all([listStaffUsersAdmin(), listAuditLogsAdmin()]);
  return NextResponse.json({ staffUsers, auditLogs });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = StaffUserCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados do colaborador inválidos." }, { status: 400 });
    const row = await prisma.staffUser.create({
      data: {
        name: parsed.data.name.trim(),
        email: parsed.data.email.trim().toLowerCase(),
        role: parsed.data.role,
        passwordHash: hashSecret(parsed.data.password),
        pinHash: parsed.data.pin ? hashSecret(parsed.data.pin) : null,
        isActive: true,
      },
    });
    await recordAuditLog({
      actorName: auth.session.name,
      actorRole: auth.session.role,
      action: "CRIAR_USUARIO",
      entity: "StaffUser",
      entityId: row.id,
      details: `${row.name} (${row.role})`,
    });
    return NextResponse.json({ staffUser: serializeStaffUser(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar usuário.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = StaffUserUpdateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const row = await prisma.staffUser.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(parsed.data.password ? { passwordHash: hashSecret(parsed.data.password) } : {}),
        ...(parsed.data.pin ? { pinHash: hashSecret(parsed.data.pin) } : {}),
      },
    });
    return NextResponse.json({ staffUser: serializeStaffUser(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar usuário.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
