import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { getServerCustomerSession } from "@/server/auth/session";
import { ensureSeeded } from "@/server/db/seed";
import { CakeOrdersClient, type SelectableDateOption } from "@/components/storefront/CakeOrdersClient";

export const dynamic = "force-dynamic";

function buildAvailableDates(count = 7, startOffsetDays = 2): SelectableDateOption[] {
  const timeZone = "America/Sao_Paulo";
  const isoFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const weekdayFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    weekday: "short",
  });
  const dayMonthFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
  });

  const now = Date.now();
  return Array.from({ length: count }, (_, idx) => {
    const dt = new Date(now + (startOffsetDays + idx) * 86_400_000);
    const iso = isoFmt.format(dt);
    const rawW = weekdayFmt.format(dt).replace(".", "");
    const weekday = rawW.charAt(0).toUpperCase() + rawW.slice(1);
    const dayMonth = dayMonthFmt.format(dt);
    return { iso, weekday, dayMonth };
  });
}

export default async function CakeOrdersPage() {
  await ensureSeeded();
  const [settingsRow, customerSession] = await Promise.all([
    getOrCreateSettings(),
    getServerCustomerSession(),
  ]);
  const storeSettings = serializeStoreSettings(settingsRow);
  const availableDates = buildAvailableDates(7, 2);

  return (
    <CakeOrdersClient
      storeSettings={storeSettings}
      availableDates={availableDates}
      loggedCustomer={
        customerSession
          ? { name: customerSession.name, phone: customerSession.phone }
          : null
      }
    />
  );
}
