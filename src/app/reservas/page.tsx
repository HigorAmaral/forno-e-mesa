import type { Metadata } from "next";
import { ReservationsPortalClient } from "@/components/ReservationsPortalClient";
import { getServerCustomerSession } from "@/lib/access-guard";
import { prisma } from "@/lib/prisma";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reservar Mesa — Forno & Mesa",
  description:
    "Reserve sua mesa online no Salão, Varanda ou Balcão do Forno & Mesa com confirmação imediata.",
};

export default async function ReservasPage() {
  let storeName = "Forno & Mesa";
  let openingHours = "Ter–Dom · 07:00 às 22:00";
  let address = "Rua das Flores, 240 — Centro";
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
      address = settings.address;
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
    <ReservationsPortalClient
      storeName={storeName}
      openingHours={openingHours}
      address={address}
      phone={phone}
      isDeliveryOpen={isDeliveryOpen}
      loggedCustomer={loggedCustomer}
    />
  );
}
