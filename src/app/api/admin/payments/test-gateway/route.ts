import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";
import { testMercadoPagoConnection } from "@/server/services/payment.service";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  const result = await testMercadoPagoConnection();
  return NextResponse.json(result);
}
