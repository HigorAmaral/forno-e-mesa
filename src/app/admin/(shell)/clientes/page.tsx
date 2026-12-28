import { listCouponsAdmin, listCustomersAdmin, listReviewsAdmin } from "@/server/services/customer.service";
import { CustomersCouponsClient } from "@/components/admin/CustomersCouponsClient";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const [customers, coupons, reviews] = await Promise.all([
    listCustomersAdmin(),
    listCouponsAdmin(),
    listReviewsAdmin(),
  ]);
  return (
    <CustomersCouponsClient
      initialCustomers={customers}
      initialCoupons={coupons}
      initialReviews={reviews}
    />
  );
}
