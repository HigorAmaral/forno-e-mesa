import { getAdminMenuCatalog } from "@/server/services/menu.service";
import { listTablesWithActiveOrders } from "@/server/services/table.service";
import { listCustomersAdmin } from "@/server/services/customer.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { PosClient } from "@/components/admin/PosClient";

export const dynamic = "force-dynamic";

export default async function AdminPosPage() {
  const [menu, tables, customers, settings] = await Promise.all([
    getAdminMenuCatalog(),
    listTablesWithActiveOrders(),
    listCustomersAdmin(),
    getOrCreateSettings(),
  ]);

  return (
    <PosClient
      categories={menu.categories}
      products={menu.products}
      tables={tables}
      customers={customers}
      storeSettings={serializeStoreSettings(settings)}
    />
  );
}
