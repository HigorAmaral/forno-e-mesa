import type { Metadata } from "next";
import { getCourierPortalData } from "@/server/services/courier-portal.service";
import { CourierPortalClient } from "@/components/courier/CourierPortalClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Minhas entregas · Forno & Mesa", robots: { index: false, follow: false } };

export default async function CourierPortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getCourierPortalData(token);
  if (!data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6 text-center">
        <div className="surface-card p-6">
          <h1 className="font-display text-xl font-bold">Link inválido</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Peça um novo link de entregador ao estabelecimento.</p>
        </div>
      </main>
    );
  }
  return <CourierPortalClient token={token} initial={data} />;
}
