import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { CustomerCreateSchema } from "@/lib/schemas";
import { normalizePhone } from "@/lib/domain";
import { hashSecret } from "@/server/auth/crypto";
import { requireOperatorSession } from "@/server/auth/session";
import { listCustomersAdmin } from "@/server/services/customer.service";
import { serializeCustomer } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;
  const customers = await listCustomersAdmin();
  return NextResponse.json({ customers });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = CustomerCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados do cliente inválidos." }, { status: 400 });
    const phoneNormalized = normalizePhone(parsed.data.phone);
    const existing = await prisma.customerProfile.findUnique({ where: { phoneNormalized } });
    if (existing) {
      return NextResponse.json({ error: "Telefone já cadastrado." }, { status: 409 });
    }
    const row = await prisma.customerProfile.create({
      data: {
        name: parsed.data.name.trim(),
        phone: parsed.data.phone.trim(),
        phoneNormalized,
        email: parsed.data.email?.trim() || null,
        favoriteItem: parsed.data.favoriteItem?.trim() || null,
        notes: parsed.data.notes?.trim() || null,
        pinHash: hashSecret("1234"),
      },
      include: { addresses: true },
    });
    return NextResponse.json({ customer: serializeCustomer(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao cadastrar cliente.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
