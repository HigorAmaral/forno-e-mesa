import { NextResponse } from "next/server";
import { trackOrderPublic } from "@/server/services/order.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim();
  const token = searchParams.get("t")?.trim();
  if (!code || !token) {
    return NextResponse.json({ error: "Código e token são obrigatórios." }, { status: 400 });
  }

  const order = await trackOrderPublic(code, token);
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado ou token inválido." }, { status: 404 });
  }

  const settings = serializeStoreSettings(await getOrCreateSettings());
  return NextResponse.json({
    order,
    store: {
      storeName: settings.storeName,
      whatsapp: settings.whatsapp,
      phone: settings.phone,
      address: settings.address,
    },
  });
}
