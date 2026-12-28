import { listProductionData } from "@/server/services/production.service";
import { getAdminMenuCatalog } from "@/server/services/menu.service";
import { ProductionClient } from "@/components/admin/ProductionClient";

export const dynamic = "force-dynamic";

export default async function AdminProductionPage() {
  const [prod, menu] = await Promise.all([listProductionData(), getAdminMenuCatalog()]);
  return <ProductionClient initialBatches={prod.batches} initialCakes={prod.cakes} products={menu.products} />;
}
