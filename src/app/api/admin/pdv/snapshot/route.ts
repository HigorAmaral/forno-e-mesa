import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";
import { getAdminMenuCatalog } from "@/server/services/menu.service";
import { listTablesWithActiveOrders } from "@/server/services/table.service";
import { listCustomersAdmin } from "@/server/services/customer.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import type { PdvOfflineSnapshotDto } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;

  const [menu, tables, customers, settings] = await Promise.all([
    getAdminMenuCatalog(),
    listTablesWithActiveOrders(),
    listCustomersAdmin(),
    getOrCreateSettings(),
  ]);

  const payload: PdvOfflineSnapshotDto = {
    categories: menu.categories,
    products: menu.products,
    tables,
    customers,
    storeSettings: serializeStoreSettings(settings),
    cachedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
