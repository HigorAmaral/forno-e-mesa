import { NextResponse } from "next/server";
import { getPublicStorefront } from "@/server/services/menu.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getPublicStorefront();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao carregar cardápio.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
