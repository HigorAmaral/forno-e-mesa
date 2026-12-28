import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { ensureSeeded } from "@/server/db/seed";
import { CakeOrdersClient } from "@/components/storefront/CakeOrdersClient";

export const dynamic = "force-dynamic";

export default async function CakeOrdersPage() {
  await ensureSeeded();
  const storeSettings = serializeStoreSettings(await getOrCreateSettings());
  return <CakeOrdersClient storeSettings={storeSettings} />;
}
