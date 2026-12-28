import { listReservations, listTablesWithActiveOrders } from "@/server/services/table.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { TablesClient } from "@/components/admin/TablesClient";

export const dynamic = "force-dynamic";

export default async function AdminTablesPage() {
  const [tables, reservations, settings] = await Promise.all([
    listTablesWithActiveOrders(),
    listReservations(),
    getOrCreateSettings(),
  ]);
  return (
    <TablesClient
      initialTables={tables}
      initialReservations={reservations}
      storeSettings={serializeStoreSettings(settings)}
    />
  );
}
