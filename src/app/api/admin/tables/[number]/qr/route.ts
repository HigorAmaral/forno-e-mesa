import os from "node:os";
import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { requireOperatorSession } from "@/server/auth/session";
import { buildTableQrPath, resolveQrOrigin } from "@/lib/domain";

export const dynamic = "force-dynamic";

function detectLanIp(): string | null {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ number: string }> },
) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;

  const { number } = await context.params;
  const tableNumber = Number(number);
  const table = await prisma.diningTable.findUnique({ where: { number: tableNumber } });
  if (!table) return NextResponse.json({ error: "Mesa não encontrada." }, { status: 404 });

  const origin = resolveQrOrigin({
    requestOrigin: new URL(request.url).origin,
    lanIp: detectLanIp(),
    customBaseUrl: process.env.NEXT_PUBLIC_APP_URL ?? null,
  });
  const url = `${origin}${buildTableQrPath(table.number, table.qrToken)}`;
  const dataUrl = await QRCode.toDataURL(url, { width: 420, margin: 2, color: { dark: "#1C1613", light: "#FFFFFF" } });

  return NextResponse.json({
    tableNumber: table.number,
    tableName: table.name,
    qrToken: table.qrToken,
    url,
    dataUrl,
  });
}
