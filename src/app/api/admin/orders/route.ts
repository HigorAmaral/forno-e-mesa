import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";
import { listOrders } from "@/server/services/order.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") ?? undefined;
  const channel = searchParams.get("channel") ?? undefined;
  const search = searchParams.get("search") ?? undefined;
  const take = Number(searchParams.get("take") ?? "120");

  const orders = await listOrders({
    status,
    channel,
    search,
    take: Number.isFinite(take) ? Math.min(250, Math.max(10, take)) : 120,
  });
  return NextResponse.json({ orders });
}
