import QRCode from "qrcode";
import Link from "next/link";
import { trackOrderPublic } from "@/server/services/order.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { OrderTrackerClient } from "@/components/storefront/OrderTrackerClient";

export const dynamic = "force-dynamic";

export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { code } = await params;
  const { t } = await searchParams;
  const token = t?.trim() ?? "";

  const order = token ? await trackOrderPublic(code, token) : null;
  if (!order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] p-6 text-center">
        <h1 className="font-display text-2xl font-bold">Pedido não encontrado</h1>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          Verifique se o link de acompanhamento foi copiado corretamente com o código de segurança.
        </p>
        <Link href="/" className="btn-primary mt-5 px-5 py-2.5 text-xs">
          Voltar ao Cardápio
        </Link>
      </div>
    );
  }

  let pixQrDataUrl: string | null = null;
  if (order.pixPayload && order.paymentMethod === "PIX" && order.paymentStatus !== "PAGO") {
    try {
      pixQrDataUrl = await QRCode.toDataURL(order.pixPayload, {
        width: 260,
        margin: 2,
        color: { dark: "#1C1613", light: "#FFFFFF" },
      });
    } catch {
      pixQrDataUrl = null;
    }
  }

  const storeSettings = serializeStoreSettings(await getOrCreateSettings());

  return (
    <OrderTrackerClient
      initialOrder={order}
      token={token}
      pixQrDataUrl={pixQrDataUrl}
      storeSettings={storeSettings}
    />
  );
}
