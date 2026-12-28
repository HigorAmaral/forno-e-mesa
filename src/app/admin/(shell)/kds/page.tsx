import { listOrders } from "@/server/services/order.service";
import { KdsClient } from "@/components/admin/KdsClient";

export const dynamic = "force-dynamic";

export default async function AdminKdsPage() {
  const orders = await listOrders({ take: 100 });
  return <KdsClient initialOrders={orders} />;
}
