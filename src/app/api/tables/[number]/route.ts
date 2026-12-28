import { NextResponse } from "next/server";
import { TableActionSchema } from "@/lib/schemas";
import { safeEqualString } from "@/server/auth/crypto";
import { getServerOperatorSession } from "@/server/auth/session";
import { getTableByNumberPublic, updateTableAction } from "@/server/services/table.service";
import { generateDirectPixQr } from "@/server/services/payment.service";
import { prisma } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ number: string }> },
) {
  const { number } = await context.params;
  const tableNumber = Number(number);
  if (!Number.isInteger(tableNumber) || tableNumber <= 0) {
    return NextResponse.json({ error: "Número de mesa inválido." }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token") ?? "";

  const table = await getTableByNumberPublic(tableNumber, token);
  if (!table) {
    return NextResponse.json({ error: "QR Code inválido ou mesa não encontrada." }, { status: 403 });
  }

  const openOrder = table.activeOrders?.[0] ?? null;
  let pixPayment = null;
  if (openOrder && openOrder.total > 0 && openOrder.paymentStatus !== "PAGO") {
    try {
      pixPayment = await generateDirectPixQr({
        amount: openOrder.total,
        txid: openOrder.code,
        description: `Mesa ${table.number} ${openOrder.code}`,
      });
    } catch {
      pixPayment = null;
    }
  }

  return NextResponse.json({ table, pixPayment });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ number: string }> },
) {
  try {
    const { number } = await context.params;
    const tableNumber = Number(number);
    if (!Number.isInteger(tableNumber) || tableNumber <= 0) {
      return NextResponse.json({ error: "Número de mesa inválido." }, { status: 400 });
    }
    const body = await request.json();
    const parsed = TableActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
    }

    const operator = await getServerOperatorSession();
    if (!operator) {
      // Public QR guests can only call waiter or request bill with a valid qrToken
      if (parsed.data.action !== "CALL_WAITER" && parsed.data.action !== "REQUEST_BILL") {
        return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
      }
      const dbTable = await prisma.diningTable.findUnique({ where: { number: tableNumber } });
      if (!dbTable || !parsed.data.qrToken || !safeEqualString(dbTable.qrToken, parsed.data.qrToken)) {
        return NextResponse.json({ error: "Token QR inválido." }, { status: 403 });
      }
    }

    const table = await updateTableAction({
      tableNumber,
      status: operator ? parsed.data.status : undefined,
      action: parsed.data.action,
    });
    return NextResponse.json({ table });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar mesa.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
