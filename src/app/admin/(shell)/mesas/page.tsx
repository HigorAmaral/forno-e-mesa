import { listTablesWithActiveOrders } from "@/server/services/table.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { TablesClient } from "@/components/admin/TablesClient";

export const dynamic = "force-dynamic";

export default async function AdminTablesPage() {
  const [tables, settings] = await Promise.all([
    listTablesWithActiveOrders(),
    getOrCreateSettings(),
  ]);
  return (
    <TablesClient
      initialTables={tables}
      storeSettings={serializeStoreSettings(settings)}
    />
  );
}
