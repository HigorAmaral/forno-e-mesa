import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { getServerCustomerSession } from "@/server/auth/session";
import { CustomerAddressSchema } from "@/lib/schemas";
import { upsertCustomerAddress } from "@/server/services/customer.service";

export async function POST(request: Request) {
  const session = await getServerCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Faça login para salvar endereços." }, { status: 401 });
  }
  try {
    const body = await request.json();
    const parsed = CustomerAddressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de endereço inválidos." }, { status: 400 });
    }
    const address = await upsertCustomerAddress(session.customerId, parsed.data);
    return NextResponse.json({ address }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao salvar endereço.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const session = await getServerCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }
  await prisma.customerAddress.deleteMany({
    where: { id, customerId: session.customerId },
  });
  return NextResponse.json({ ok: true });
}
