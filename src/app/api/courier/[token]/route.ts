import { NextResponse } from "next/server";
import { checkRateLimit } from "@/server/auth/crypto";
import { courierAct, getCourierPortalData } from "@/server/services/courier-portal.service";

export const dynamic = "force-dynamic";

function limited(request: Request, token: string) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return !checkRateLimit(`courier:${ip}:${token.slice(0, 8)}`, 120, 5 * 60 * 1000).allowed;
}

export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (limited(request, token)) return NextResponse.json({ error: "Muitas requisições." }, { status: 429 });
  const data = await getCourierPortalData(token);
  if (!data) return NextResponse.json({ error: "Link inválido ou desativado." }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (limited(request, token)) return NextResponse.json({ error: "Muitas requisições." }, { status: 429 });
  try {
    const body = await request.json();
    const orderId = Number(body.orderId);
    const action = body.action === "DELIVER" ? "DELIVER" : body.action === "DISPATCH" ? "DISPATCH" : null;
    const method = ["DINHEIRO", "PIX", "CREDITO", "DEBITO"].includes(body.collectMethod) ? body.collectMethod : undefined;
    if (!Number.isInteger(orderId) || !action) {
      return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
    }
    await courierAct(token, { orderId, action, collectMethod: method });
    const data = await getCourierPortalData(token);
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar entrega.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
