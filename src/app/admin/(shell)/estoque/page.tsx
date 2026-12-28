import { listInventoryAndMovements } from "@/server/services/production.service";
import { getCashStatus } from "@/server/services/finance.service";
import { InventoryCashClient } from "@/components/admin/InventoryCashClient";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const [inv, cash] = await Promise.all([listInventoryAndMovements(), getCashStatus()]);
  return (
    <InventoryCashClient
      initialIngredients={inv.ingredients}
      initialProducts={inv.products}
      initialMovements={inv.movements}
      initialOpenCash={cash.openSession}
      initialSessions={cash.sessions}
    />
  );
}
