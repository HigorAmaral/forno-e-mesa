import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { ReviewReplySchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { listReviewsAdmin } from "@/server/services/customer.service";
import { serializeReview } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  const reviews = await listReviewsAdmin();
  return NextResponse.json({ reviews });
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = ReviewReplySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Resposta inválida." }, { status: 400 });
    const row = await prisma.orderReview.update({
      where: { id: parsed.data.id },
      data: { replyText: parsed.data.replyText.trim(), repliedAt: new Date() },
      include: { order: { select: { code: true, channel: true } } },
    });
    return NextResponse.json({ review: serializeReview(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao responder avaliação.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
