import type { Metadata } from "next";
import { CakeOrderPortalClient } from "@/components/CakeOrderPortalClient";
import { getServerCustomerSession } from "@/lib/access-guard";
import { prisma } from "@/lib/prisma";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Encomendar Bolos & Tortas — Forno & Mesa",
  description:
    "Monte seu bolo artesanal personalizado sob encomenda com cálculo imediato e envio direto para a confeitaria do Forno & Mesa.",
};

export default async function EncomendasPage() {
  let storeName = "Forno & Mesa";
  let openingHours = "Ter–Dom · 07:00 às 22:00";
  let phone = "(11) 99999-0000";
  let isDeliveryOpen = true;
  let loggedCustomer: { name: string; phone: string } | null = null;

  try {
    await ensureSeeded();
    const [settings, session] = await Promise.all([
      prisma.storeSettings.findUnique({ where: { id: 1 } }),
      getServerCustomerSession(),
    ]);
    if (settings) {
      storeName = settings.storeName;
      openingHours = settings.openingHours;
      phone = settings.phone;
      isDeliveryOpen = settings.isDeliveryOpen;
    }
    if (session) {
      const cust = await prisma.customerProfile.findUnique({
        where: { id: session.customerId },
        select: { name: true, phone: true },
      });
      if (cust) loggedCustomer = cust;
    }
  } catch {
    // Graceful fallback if DB offline
  }

  return (
    <CakeOrderPortalClient
      storeName={storeName}
      openingHours={openingHours}
      phone={phone}
      isDeliveryOpen={isDeliveryOpen}
      loggedCustomer={loggedCustomer}
    />
  );
}
