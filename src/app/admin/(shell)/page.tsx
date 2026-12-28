import { getDashboardSnapshot } from "@/server/services/admin.service";
import { DashboardClient } from "@/components/admin/DashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const snapshot = await getDashboardSnapshot();
  return <DashboardClient initialData={snapshot} />;
}
