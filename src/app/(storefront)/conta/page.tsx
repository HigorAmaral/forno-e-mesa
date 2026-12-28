import { getPublicStorefront } from "@/server/services/menu.service";
import { getServerCustomerSession } from "@/server/auth/session";
import { getCustomerPortalData } from "@/server/services/customer.service";
import { CustomerPortalClient } from "@/components/storefront/CustomerPortalClient";

export const dynamic = "force-dynamic";

export default async function CustomerAccountPage() {
  const [storefront, session] = await Promise.all([
    getPublicStorefront(),
    getServerCustomerSession(),
  ]);
  const portal = session ? await getCustomerPortalData(session.customerId) : null;
  const allProducts = storefront.categories.flatMap((c) =>
    (c.products ?? []).map((p) => ({ ...p, category: c })),
  );

  return (
    <CustomerPortalClient
      storeSettings={storefront.storeSettings}
      zones={storefront.zones}
      products={allProducts}
      initialCustomer={portal?.customer ?? null}
      initialOrders={portal?.orders ?? []}
      initialReservations={portal?.reservations ?? []}
      initialCakes={portal?.cakes ?? []}
    />
  );
}
