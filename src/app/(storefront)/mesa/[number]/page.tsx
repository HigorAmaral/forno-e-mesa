import Link from "next/link";
import { getPublicStorefront } from "@/server/services/menu.service";
import { getTableByNumberPublic } from "@/server/services/table.service";
import { TableMenuClient } from "@/components/storefront/TableMenuClient";

export const dynamic = "force-dynamic";

export default async function TableQrPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { number } = await params;
  const { token } = await searchParams;
  const tableNumber = Number(number);
  const qrToken = token?.trim() ?? "";

  const [table, storefront] = await Promise.all([
    Number.isInteger(tableNumber) && qrToken
      ? getTableByNumberPublic(tableNumber, qrToken)
      : Promise.resolve(null),
    getPublicStorefront(),
  ]);

  if (!table) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] p-6 text-center">
        <h1 className="font-display text-2xl font-bold">QR Code Inválido</h1>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          Escaneie novamente o QR Code na sua mesa ou solicite auxílio a um garçom.
        </p>
        <Link href="/" className="btn-primary mt-5 px-5 py-2.5 text-xs">
          Ver Cardápio Delivery
        </Link>
      </div>
    );
  }

  return (
    <TableMenuClient
      initialTable={table}
      qrToken={qrToken}
      categories={storefront.categories}
      storeName={storefront.storeSettings.storeName}
    />
  );
}
