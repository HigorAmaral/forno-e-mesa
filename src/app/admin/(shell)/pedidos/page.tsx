import { listOrders } from "@/server/services/order.service";
import { listCouriers, listDeliveryZones } from "@/server/services/delivery.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { getServerOperatorSession } from "@/server/auth/session";
import { OrdersManagerClient } from "@/components/admin/OrdersManagerClient";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const [orders, zones, couriers, settings, session] = await Promise.all([
    listOrders({ take: 150 }),
    listDeliveryZones(),
    listCouriers(),
    getOrCreateSettings(),
    getServerOperatorSession(),
  ]);

  return (
    <OrdersManagerClient
      initialOrders={orders}
      initialZones={zones}
      initialCouriers={couriers}
      storeSettings={serializeStoreSettings(settings)}
      canManageConfig={session?.role === "ADMIN" || session?.role === "GERENTE"}
    />
  );
}
