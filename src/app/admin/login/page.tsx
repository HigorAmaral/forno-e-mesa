import { redirect } from "next/navigation";
import { getServerOperatorSession } from "@/server/auth/session";
import { sanitizeNextPath } from "@/server/auth/route-policy";
import { getOrCreateSettings } from "@/server/services/serializers";
import { AdminLoginClient } from "@/components/admin/AdminLoginClient";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const { next, reason } = await searchParams;
  const session = await getServerOperatorSession();
  const safeNext = sanitizeNextPath(next);
  if (session) redirect(safeNext);

  const settings = await getOrCreateSettings();
  const notice =
    reason === "auth"
      ? "Faça login para acessar o painel interno."
      : reason === "forbidden"
        ? "Seu perfil anterior não tinha acesso a essa página."
        : null;

  return <AdminLoginClient nextPath={safeNext} authNotice={notice} storeName={settings.storeName} />;
}
