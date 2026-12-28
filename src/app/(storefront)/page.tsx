import { getPublicStorefront } from "@/server/services/menu.service";
import { getServerCustomerSession } from "@/server/auth/session";
import { getCustomerPortalData } from "@/server/services/customer.service";
import { StorefrontHomeClient } from "@/components/storefront/StorefrontHomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [data, customerSession] = await Promise.all([
    getPublicStorefront(),
    getServerCustomerSession(),
  ]);

  const portal = customerSession
    ? await getCustomerPortalData(customerSession.customerId)
    : null;

  return (
    <StorefrontHomeClient
      initialData={data}
      loggedCustomer={portal?.customer ?? null}
    />
  );
}
