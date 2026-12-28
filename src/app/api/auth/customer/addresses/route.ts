import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerCustomerSession } from "@/server/auth/session";
import { CustomerAddressSchema } from "@/lib/schemas";
import {
  deleteCustomerAddress,
  listCustomerAddresses,
  setDefaultCustomerAddress,
  upsertCustomerAddress,
} from "@/server/services/customer.service";

const SetDefaultAddressSchema = z.object({
  id: z.number().int().positive(),
  setDefault: z.literal(true),
});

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
    const addresses = await listCustomerAddresses(session.customerId);
    return NextResponse.json({ address, addresses }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao salvar endereço.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const session = await getServerCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  try {
    const body = await request.json();
    const parsed = SetDefaultAddressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
    }
    const addresses = await setDefaultCustomerAddress(session.customerId, parsed.data.id);
    if (!addresses) {
      return NextResponse.json({ error: "Endereço não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, addresses });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar endereço.";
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
  const addresses = await deleteCustomerAddress(session.customerId, id);
  return NextResponse.json({ ok: true, addresses });
}
