import { ErpWorkspace } from "@/components/ErpWorkspace";
import { OperatorLockScreen } from "@/components/OperatorLockScreen";
import { getServerOperatorSession } from "@/lib/access-guard";
import { prisma } from "@/lib/prisma";
import { ensureSeeded } from "@/lib/seed";
import { getWorkspaceSnapshot } from "@/lib/workspace-service";
import type { WorkspaceSnapshotDto } from "@/types/erp";

export const dynamic = "force-dynamic";

const EMPTY_SNAPSHOT: WorkspaceSnapshotDto = {
  categories: [],
  products: [],
  ingredients: [],
  tables: [],
  orders: [],
  batches: [],
  cakeOrders: [],
  openCashSession: null,
  cashSessions: [],
  customers: [],
  shiftNotes: [],
  financialEntries: [],
  deliveryZones: [],
  storeSettings: {
    id: 1,
    storeName: "Forno & Mesa",
    slogan: "Padaria Artesanal, Cafeteria & Bistrô",
    phone: "(11) 99999-0000",
    address: "Rua das Flores, 240 — Centro",
    openingHours: "Ter–Dom · 07:00 às 22:00",
    isDeliveryOpen: true,
    dailyGoal: 2500,
    defaultServiceFeePct: 10,
    freeDeliveryAbove: 150,
    creditCardFeePct: 3.2,
    debitCardFeePct: 1.6,
    updatedAt: new Date().toISOString(),
  },
  staffUsers: [],
  coupons: [],
  reservations: [],
  reviews: [],
  auditLogs: [],
  metrics: {
    revenueToday: 0,
    paidCount: 0,
    avgTicket: 0,
    activeOrdersCount: 0,
    occupiedTables: 0,
    totalTables: 0,
    lowStockAlerts: 0,
    activeCakeOrders: 0,
    kdsPendingCount: 0,
    activeDeliveries: 0,
    deliveryRevenue: 0,
    waiterCallsCount: 0,
    averageRating: 5,
    reviewsCount: 0,
  },
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const operatorSession = await getServerOperatorSession();
  if (!operatorSession) {
    let storeName = "Forno & Mesa";
    let slogan = "Padaria Artesanal, Cafeteria & Bistrô";
    let openingHours = "Ter–Dom · 07:00 às 22:00";
    let address = "Rua das Flores, 240 — Centro";
    let phone = "(11) 99999-0000";
    let isDeliveryOpen = true;
    let featuredProducts: Array<{
      id: number;
      name: string;
      description: string;
      price: number;
      unit: string;
      imageUrl: string | null;
      sector: string;
    }> = [];
    let activeCoupons: Array<{ code: string; label: string }> = [];
    let recentReviews: Array<{
      id: number;
      rating: number;
      comment: string;
      customerName: string;
    }> = [];
    let averageRating = 4.9;
    let reviewsCount = 0;

    try {
      await ensureSeeded();
      const [s, prods, coups, revs] = await Promise.all([
        prisma.storeSettings.findUnique({ where: { id: 1 } }),
        prisma.product.findMany({
          where: { isAvailable: true },
          include: { category: true },
          orderBy: [{ isFeatured: "desc" }, { id: "asc" }],
          take: 4,
        }),
        prisma.promoCoupon.findMany({
          where: { isActive: true },
          orderBy: { id: "asc" },
          take: 4,
        }),
        prisma.orderReview.findMany({
          orderBy: { createdAt: "desc" },
          take: 6,
        }),
      ]);

      if (s) {
        storeName = s.storeName;
        slogan = s.slogan;
        openingHours = s.openingHours;
        address = s.address;
        phone = s.phone;
        isDeliveryOpen = s.isDeliveryOpen;
      }

      featuredProducts = prods.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        price: p.price,
        unit: p.unit,
        imageUrl: p.imageUrl,
        sector: p.category.sector,
      }));

      activeCoupons = coups.map((c) => ({ code: c.code, label: c.label }));

      if (revs.length > 0) {
        reviewsCount = revs.length;
        averageRating =
          revs.reduce((acc, r) => acc + r.rating, 0) / revs.length;
        recentReviews = revs
          .filter((r) => Boolean(r.comment && r.comment.trim()))
          .slice(0, 3)
          .map((r) => ({
            id: r.id,
            rating: r.rating,
            comment: r.comment ?? "",
            customerName: r.customerName ?? "Cliente Forno & Mesa",
          }));
      }
    } catch {
      // Fallback to defaults if DB offline
    }
    const authNotice =
      reason === "forbidden"
        ? "Acesso negado para essa rota com o perfil anterior."
        : reason === "auth"
          ? "Faça login para acessar a área interna do sistema."
          : null;
    return (
      <OperatorLockScreen
        storeName={storeName}
        slogan={slogan}
        openingHours={openingHours}
        address={address}
        phone={phone}
        isDeliveryOpen={isDeliveryOpen}
        featuredProducts={featuredProducts}
        activeCoupons={activeCoupons}
        recentReviews={recentReviews}
        averageRating={averageRating}
        reviewsCount={reviewsCount}
        authNotice={authNotice}
      />
    );
  }

  let dbError: string | null = null;
  let snapshot: WorkspaceSnapshotDto = EMPTY_SNAPSHOT;

  try {
    const raw = await getWorkspaceSnapshot(operatorSession.role);
    snapshot = JSON.parse(JSON.stringify(raw)) as WorkspaceSnapshotDto;
  } catch (err) {
    dbError =
      err instanceof Error ? err.message : "Erro ao conectar no banco PostgreSQL.";
  }

  return (
    <ErpWorkspace
      initialData={snapshot}
      operatorSession={operatorSession}
      dbError={dbError}
    />
  );
}
