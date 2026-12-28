import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { ensureSeeded } from "@/server/db/seed";
import { ReservationsClient } from "@/components/storefront/ReservationsClient";

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  await ensureSeeded();
  const storeSettings = serializeStoreSettings(await getOrCreateSettings());
  return <ReservationsClient storeSettings={storeSettings} />;
}
