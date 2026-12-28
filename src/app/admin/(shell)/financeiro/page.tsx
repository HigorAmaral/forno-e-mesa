import { getFinanceOverview } from "@/server/services/finance.service";
import { FinanceClient } from "@/components/admin/FinanceClient";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const data = await getFinanceOverview();
  return (
    <FinanceClient
      initialDre={data.dre}
      initialEntries={data.entries}
      initialSettlements={data.courierSettlements}
      menuEngineering={data.menuEngineering}
      analytics={{ abc: data.abc, comparison: data.comparison, losses: data.losses, lossesTotal: data.lossesTotal }}
    />
  );
}
