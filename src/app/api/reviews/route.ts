import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { safeEqualString } from "@/server/auth/crypto";
import { ReviewCreateSchema } from "@/lib/schemas";
import { serializeReview } from "@/server/services/serializers";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ReviewCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da avaliação inválidos." }, { status: 400 });
    }
    const order = await prisma.order.findUnique({
      where: { code: parsed.data.code.trim().toUpperCase() },
      include: { review: true },
    });
    if (!order || !order.trackingToken || !safeEqualString(order.trackingToken, parsed.data.token)) {
      return NextResponse.json({ error: "Pedido não encontrado ou token inválido." }, { status: 404 });
    }
    if (order.review) {
      return NextResponse.json({ error: "Este pedido já foi avaliado." }, { status: 409 });
    }
    const review = await prisma.orderReview.create({
      data: {
        orderId: order.id,
        rating: parsed.data.rating,
        comment: parsed.data.comment?.trim() || null,
        customerName: order.customerName ?? "Cliente",
      },
      include: { order: { select: { code: true, channel: true } } },
    });
    return NextResponse.json({ review: serializeReview(review) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao salvar avaliação.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
