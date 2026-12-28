import { redirect } from "next/navigation";
import { getServerOperatorSession } from "@/server/auth/session";
import { getOrCreateSettings } from "@/server/services/serializers";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerOperatorSession();
  if (!session) redirect("/admin/login?reason=auth");
  const settings = await getOrCreateSettings();

  return (
    <AdminShell
      session={session}
      storeName={settings.storeName}
      storeAddress={settings.address}
      storePhone={settings.phone}
      initialDeliveryOpen={settings.isDeliveryOpen}
    >
      {children}
    </AdminShell>
  );
}
