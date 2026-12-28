import { listAuditLogsAdmin, listStaffUsersAdmin } from "@/server/services/admin.service";
import {
  generateDirectPixQr,
  getPaymentGatewayStatus,
} from "@/server/services/payment.service";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";
import { SettingsTeamClient } from "@/components/admin/SettingsTeamClient";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const [settings, staff, auditLogs] = await Promise.all([
    getOrCreateSettings(),
    listStaffUsersAdmin(),
    listAuditLogsAdmin(),
  ]);
  const serializedSettings = serializeStoreSettings(settings);
  const gatewayStatus = getPaymentGatewayStatus();
  let initialPixQrDataUrl: string | null = null;
  if (serializedSettings.pixKey.trim()) {
    try {
      const preview = await generateDirectPixQr({
        amount: 50,
        txid: "TESTE01",
        description: "Teste PIX Forno e Mesa",
        settings: {
          pixKey: serializedSettings.pixKey,
          pixMerchantName: serializedSettings.pixMerchantName,
          pixMerchantCity: serializedSettings.pixMerchantCity,
        },
      });
      initialPixQrDataUrl = preview.qrDataUrl;
    } catch {
      initialPixQrDataUrl = null;
    }
  }

  return (
    <SettingsTeamClient
      initialSettings={serializedSettings}
      initialStaff={staff}
      initialAuditLogs={auditLogs}
      gatewayStatus={gatewayStatus}
      initialPixQrDataUrl={initialPixQrDataUrl}
    />
  );
}
