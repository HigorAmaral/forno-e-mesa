import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";
import { getDashboardSnapshot } from "@/server/services/admin.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession();
  if (auth.error) return auth.error;
  try {
    const snapshot = await getDashboardSnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao carregar painel.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
