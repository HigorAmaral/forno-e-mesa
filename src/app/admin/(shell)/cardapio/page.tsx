import { getAdminMenuCatalog } from "@/server/services/menu.service";
import { listInventoryAndMovements } from "@/server/services/production.service";
import { MenuEditorClient } from "@/components/admin/MenuEditorClient";

export const dynamic = "force-dynamic";

export default async function AdminMenuPage() {
  const [menu, inv] = await Promise.all([
    getAdminMenuCatalog(),
    listInventoryAndMovements(),
  ]);
  return (
    <MenuEditorClient
      initialCategories={menu.categories}
      initialProducts={menu.products}
      ingredients={inv.ingredients}
    />
  );
}
