import { NextResponse } from "next/server";
import { prisma, toNum } from "@/server/db/prisma";
import { CakeOrderSchema, UpdateCakeOrderSchema } from "@/lib/schemas";
import { roundMoney } from "@/lib/domain";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { createCakeOrder, listProductionData } from "@/server/services/production.service";
import { serializeCakeOrder } from "@/server/services/serializers";
import { notifyCakeReady } from "@/server/services/notifications.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;
  const data = await listProductionData();
  return NextResponse.json({ cakes: data.cakes });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "COZINHA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = CakeOrderSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const cake = await createCakeOrder({ ...parsed.data, status: "CONFIRMADA" });
    return NextResponse.json({ cake }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao registrar encomenda.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "COZINHA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = UpdateCakeOrderSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

    const { row, depositDelta } = await prisma.$transaction(async (tx) => {
      const existing = await tx.cakeCustomOrder.findUnique({ where: { id: parsed.data.id } });
      if (!existing) throw new Error("Encomenda não encontrada.");

      const prevDeposit = toNum(existing.depositPaid);
      const nextDeposit =
        parsed.data.depositPaid !== undefined ? roundMoney(parsed.data.depositPaid) : prevDeposit;
      const delta = roundMoney(nextDeposit - prevDeposit);

      const updated = await tx.cakeCustomOrder.update({
        where: { id: parsed.data.id },
        data: {
          status: parsed.data.status,
          ...(parsed.data.depositPaid !== undefined ? { depositPaid: nextDeposit } : {}),
        },
      });

      if (delta > 0) {
        const openSession = await tx.cashRegisterSession.findFirst({
          where: { status: "ABERTO" },
          orderBy: { openedAt: "desc" },
        });
        if (openSession) {
          await tx.cashMovement.create({
            data: {
              sessionId: openSession.id,
              type: "VENDA",
              paymentMethod: "PIX",
              amount: delta,
              description: `Sinal encomenda ${updated.code}`,
              actorName: auth.session.name,
            },
          });
        }
      }

      return { row: updated, depositDelta: delta };
    });

    if (depositDelta > 0) {
      await recordAuditLog({
        actorName: auth.session.name,
        actorRole: auth.session.role,
        action: "CONFIRMAR_SINAL_ENCOMENDA",
        entity: "CakeCustomOrder",
        entityId: row.code,
        details: `+R$ ${depositDelta.toFixed(2)} (total pago: R$ ${toNum(row.depositPaid).toFixed(2)})`,
      });
    }

    if (parsed.data.status === "PRONTA") {
      void notifyCakeReady({
        code: row.code,
        title: row.title,
        customerName: row.customerName,
        customerPhone: row.customerPhone,
        deliveryDate: row.deliveryDate,
        deliverySlot: row.deliverySlot,
      });
    }

    return NextResponse.json({ cake: serializeCakeOrder(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar encomenda.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
