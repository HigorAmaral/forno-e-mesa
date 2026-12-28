import { prisma, toNum } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import { evaluateStoreOpenStatus, slugify } from "../../lib/domain/index.ts";
import type { CategoryDto, ProductDto, StorefrontPublicPayload } from "../../lib/types.ts";
import {
  getOrCreateSettings,
  serializeCategory,
  serializeCoupon,
  serializeDeliveryZone,
  serializeProduct,
  serializeReview,
  serializeStoreSettings,
} from "./serializers.ts";
import { getPaymentGatewayStatus } from "./payment.service.ts";

export async function getPublicStorefront(): Promise<StorefrontPublicPayload> {
  await ensureSeeded();

  const [settingsRow, categories, zones, coupons, reviewAgg, recentReviews, ovenBatches] = await Promise.all([
    getOrCreateSettings(),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      include: {
        products: {
          where: { isAvailable: true, showInDelivery: true },
          orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
          include: {
            modifierGroups: {
              orderBy: { sortOrder: "asc" },
              include: {
                options: {
                  where: { isAvailable: true },
                  orderBy: { sortOrder: "asc" },
                },
              },
            },
          },
        },
      },
    }),
    prisma.deliveryZone.findMany({
      where: { isActive: true },
      orderBy: { fee: "asc" },
    }),
    prisma.promoCoupon.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
    }),
    prisma.orderReview.aggregate({
      _avg: { rating: true },
      _count: { id: true },
    }),
    prisma.orderReview.findMany({
      include: { order: { select: { code: true, channel: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.bakeryBatch.findMany({
      where: {
        OR: [
          { status: "NO_FORNO" },
          { status: "PRONTA", createdAt: { gte: new Date(Date.now() - 3 * 3600_000) } },
        ],
        product: { isAvailable: true },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const now = new Date();
  const validCoupons = coupons.filter((c) => {
    if (c.expiresAt && c.expiresAt.getTime() < now.getTime()) return false;
    if (c.maxUses && c.usageCount >= c.maxUses) return false;
    return true;
  });

  const storeSettings = serializeStoreSettings(settingsRow);
  const openStatus = evaluateStoreOpenStatus({
    manualOpen: storeSettings.isDeliveryOpen,
    businessHoursJson: storeSettings.businessHoursJson,
    closedMessage: storeSettings.closedMessage,
    enforceSchedule: storeSettings.enforceSchedule,
  });

  return {
    storeSettings,
    paymentGateway: getPaymentGatewayStatus(),
    openStatus,
    categories: categories.map(serializeCategory),
    zones: zones.map(serializeDeliveryZone),
    coupons: validCoupons.map(serializeCoupon),
    averageRating: reviewAgg._avg.rating ? Number(reviewAgg._avg.rating.toFixed(1)) : 5.0,
    reviewsCount: reviewAgg._count.id,
    recentReviews: recentReviews.map(serializeReview),
    ovenNow: ovenBatches.map((b) => ({
      productId: b.productId,
      name: b.productName,
      status: b.status,
      bakeTime: b.bakeTime,
    })),
  };
}

export async function getAdminMenuCatalog(): Promise<{
  categories: CategoryDto[];
  products: ProductDto[];
}> {
  await ensureSeeded();
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.product.findMany({
      include: {
        category: true,
        modifierGroups: {
          orderBy: { sortOrder: "asc" },
          include: { options: { orderBy: { sortOrder: "asc" } } },
        },
        recipeItems: {
          include: {
            ingredient: {
              select: { id: true, name: true, unit: true, costPerUnit: true, currentQty: true },
            },
          },
        },
      },
      orderBy: [{ categoryId: "asc" }, { name: "asc" }],
    }),
  ]);

  return {
    categories: categories.map(serializeCategory),
    products: products.map(serializeProduct),
  };
}

export async function createCategory(data: {
  name: string;
  description?: string | null;
  sector: string;
  sortOrder?: number;
  isActive?: boolean;
}) {
  const baseSlug = slugify(data.name) || "categoria";
  const count = await prisma.category.count();
  const exists = await prisma.category.findUnique({ where: { slug: baseSlug } });
  const slug = exists ? `${baseSlug}-${count + 1}` : baseSlug;
  const row = await prisma.category.create({
    data: {
      name: data.name.trim(),
      slug,
      description: data.description?.trim() || null,
      sector: data.sector,
      sortOrder: data.sortOrder ?? count + 1,
      isActive: data.isActive ?? true,
    },
  });
  return serializeCategory(row);
}

export async function createProduct(data: {
  sku?: string;
  name: string;
  description: string;
  imageUrl?: string | null;
  price: number;
  compareAtPrice?: number | null;
  unit: string;
  prepStation: string;
  prepTimeMinutes: number;
  tags?: string[];
  categoryId: number;
  isAvailable?: boolean;
  isFeatured?: boolean;
  showInDelivery?: boolean;
  showInMenu?: boolean;
  trackStock?: boolean;
  stockQty: number;
  minStockQty: number;
}) {
  const last = await prisma.product.findFirst({ orderBy: { id: "desc" }, select: { id: true } });
  const seq = (last?.id ?? 0) + 1;
  const sku = data.sku?.trim().toUpperCase() || `PRD-${String(seq).padStart(3, "0")}`;
  const baseSlug = slugify(data.name) || `produto-${seq}`;
  const slugExists = await prisma.product.findUnique({ where: { slug: baseSlug } });
  const slug = slugExists ? `${baseSlug}-${seq}` : baseSlug;

  const row = await prisma.product.create({
    data: {
      sku,
      slug,
      name: data.name.trim(),
      description: data.description.trim(),
      imageUrl: data.imageUrl?.trim() || null,
      price: data.price,
      compareAtPrice: data.compareAtPrice ?? null,
      unit: data.unit,
      prepStation: data.prepStation,
      prepTimeMinutes: data.prepTimeMinutes,
      tags: data.tags ?? [],
      categoryId: data.categoryId,
      isAvailable: data.isAvailable ?? true,
      isFeatured: data.isFeatured ?? false,
      showInDelivery: data.showInDelivery ?? true,
      showInMenu: data.showInMenu ?? true,
      trackStock: data.trackStock ?? true,
      stockQty: data.stockQty,
      minStockQty: data.minStockQty,
    },
    include: {
      category: true,
      modifierGroups: { include: { options: true } },
      recipeItems: { include: { ingredient: true } },
    },
  });
  return serializeProduct(row);
}

export async function updateProductModifiers(
  productId: number,
  groups: Array<{
    name: string;
    description?: string | null;
    required: boolean;
    minSelect: number;
    maxSelect: number;
    sortOrder: number;
    options: Array<{
      name: string;
      priceDelta: number;
      isAvailable: boolean;
      sortOrder: number;
    }>;
  }>,
) {
  await prisma.$transaction(async (tx) => {
    await tx.modifierGroup.deleteMany({ where: { productId } });
    for (let i = 0; i < groups.length; i += 1) {
      const g = groups[i];
      await tx.modifierGroup.create({
        data: {
          productId,
          name: g.name.trim(),
          description: g.description?.trim() || null,
          required: g.required,
          minSelect: g.required ? Math.max(1, g.minSelect) : g.minSelect,
          maxSelect: Math.max(g.required ? Math.max(1, g.minSelect) : g.minSelect, g.maxSelect),
          sortOrder: g.sortOrder ?? i,
          options: {
            create: g.options.map((o, oi) => ({
              name: o.name.trim(),
              priceDelta: toNum(o.priceDelta),
              isAvailable: o.isAvailable,
              sortOrder: o.sortOrder ?? oi,
            })),
          },
        },
      });
    }
  });

  const updated = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      category: true,
      modifierGroups: {
        orderBy: { sortOrder: "asc" },
        include: { options: { orderBy: { sortOrder: "asc" } } },
      },
      recipeItems: { include: { ingredient: true } },
    },
  });
  if (!updated) throw new Error("Produto não encontrado.");
  return serializeProduct(updated);
}

export async function updateProductRecipe(
  productId: number,
  items: Array<{ ingredientId: number; qtyRequired: number }>,
) {
  await prisma.$transaction(async (tx) => {
    await tx.recipeItem.deleteMany({ where: { productId } });
    if (items.length > 0) {
      await tx.recipeItem.createMany({
        data: items.map((it) => ({
          productId,
          ingredientId: it.ingredientId,
          qtyRequired: it.qtyRequired,
        })),
      });
    }
  });
  const updated = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      category: true,
      modifierGroups: { include: { options: true } },
      recipeItems: { include: { ingredient: true } },
    },
  });
  if (!updated) throw new Error("Produto não encontrado.");
  return serializeProduct(updated);
}
