import { listAuditLogsAdmin, listStaffUsersAdmin } from "@/server/services/admin.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { SettingsTeamClient } from "@/components/admin/SettingsTeamClient";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const [settings, staff, auditLogs] = await Promise.all([
    getOrCreateSettings(),
    listStaffUsersAdmin(),
    listAuditLogsAdmin(),
  ]);
  return (
    <SettingsTeamClient
      initialSettings={serializeStoreSettings(settings)}
      initialStaff={staff}
      initialAuditLogs={auditLogs}
    />
  );
}
