import { prisma, toNum } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import { roundMoney } from "../../lib/domain/money.ts";
import { normalizePhone } from "../../lib/domain/validation.ts";
import { eventBus } from "../events/bus.ts";
import { serializeBatch, serializeCakeOrder, serializeIngredient, serializeStockMovement } from "./serializers.ts";

export async function listProductionData() {
  await ensureSeeded();
  const [batches, cakes] = await Promise.all([
    prisma.bakeryBatch.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.cakeCustomOrder.findMany({ orderBy: [{ deliveryDate: "asc" }, { createdAt: "desc" }], take: 50 }),
  ]);
  return {
    batches: batches.map(serializeBatch),
    cakes: cakes.map(serializeCakeOrder),
  };
}

export async function createBatch(data: {
  productId: number;
  plannedQty: number;
  bakeTime: string;
  notes?: string;
}) {
  const product = await prisma.product.findUnique({ where: { id: data.productId } });
  if (!product) throw new Error("Produto não encontrado.");
  const row = await prisma.bakeryBatch.create({
    data: {
      productId: product.id,
      productName: product.name,
      plannedQty: data.plannedQty,
      bakeTime: data.bakeTime,
      status: "AGENDADA",
      notes: data.notes?.trim() || null,
    },
  });
  return serializeBatch(row);
}

export async function updateBatchStatus(
  id: number,
  status: "AGENDADA" | "NO_FORNO" | "PRONTA",
  producedQty: number | undefined,
  actorName: string,
) {
  return prisma.$transaction(async (tx) => {
    const batch = await tx.bakeryBatch.findUnique({ where: { id } });
    if (!batch) throw new Error("Fornada não encontrada.");

    const finalQty =
      status === "PRONTA"
        ? producedQty !== undefined && producedQty > 0
          ? producedQty
          : toNum(batch.plannedQty)
        : toNum(batch.producedQty);

    if (status === "PRONTA" && batch.status !== "PRONTA") {
      const product = await tx.product.findUnique({ where: { id: batch.productId } });
      if (product) {
        await tx.product.update({
          where: { id: product.id },
          data: { stockQty: roundMoney(toNum(product.stockQty) + finalQty) },
        });
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: "FORNADA",
            qtyDelta: finalQty,
            reason: `Fornada #${batch.id} (${batch.bakeTime}) finalizada`,
            actorName,
          },
        });
      }
    }

    const updated = await tx.bakeryBatch.update({
      where: { id },
      data: { status, producedQty: finalQty },
    });
    return serializeBatch(updated);
  });
}

export async function createCakeOrder(data: {
  customerName: string;
  customerPhone: string;
  title: string;
  weightKg: number;
  flavor: string;
  filling: string;
  themeNotes?: string;
  deliveryDate: string;
  deliverySlot?: string;
  totalPrice: number;
  depositPaid?: number;
  status?: string;
}) {
  await ensureSeeded();
  const last = await prisma.cakeCustomOrder.findFirst({ orderBy: { id: "desc" }, select: { id: true } });
  const code = `ENC-${String((last?.id ?? 0) + 1).padStart(4, "0")}`;

  const row = await prisma.cakeCustomOrder.create({
    data: {
      code,
      customerName: data.customerName.trim(),
      customerPhone: data.customerPhone.trim(),
      customerPhoneNormalized: normalizePhone(data.customerPhone),
      title: data.title.trim(),
      weightKg: data.weightKg,
      flavor: data.flavor.trim(),
      filling: data.filling.trim(),
      themeNotes: data.themeNotes?.trim() || null,
      deliveryDate: data.deliveryDate,
      deliverySlot: data.deliverySlot ?? "14:00",
      totalPrice: data.totalPrice,
      depositPaid: data.depositPaid ?? 0,
      status: data.status ?? "ORCAMENTO",
    },
  });

  eventBus.publish({
    type: "cake.created",
    summary: `Encomenda ${row.code} — ${row.title}`,
  });

  return serializeCakeOrder(row);
}

export async function listInventoryAndMovements() {
  await ensureSeeded();
  const [ingredients, movements, products] = await Promise.all([
    prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({
      include: {
        ingredient: { select: { name: true } },
        product: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.product.findMany({
      where: { isAvailable: true },
      select: { id: true, name: true, stockQty: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    ingredients: ingredients.map(serializeIngredient),
    products: products.map((p) => ({ id: p.id, name: p.name, stockQty: toNum(p.stockQty) })),
    movements: movements.map(serializeStockMovement),
  };
}

export async function registerStockMovement(params: {
  ingredientId?: number;
  productId?: number;
  type: "ENTRADA" | "PERDA" | "AJUSTE";
  qtyDelta: number;
  unitCost?: number;
  reason: string;
  actorName: string;
}) {
  return prisma.$transaction(async (tx) => {
    const signedDelta =
      params.type === "PERDA"
        ? -Math.abs(params.qtyDelta)
        : params.type === "ENTRADA"
          ? Math.abs(params.qtyDelta)
          : params.qtyDelta;

    if (params.ingredientId) {
      const ing = await tx.ingredient.findUnique({ where: { id: params.ingredientId } });
      if (!ing) throw new Error("Insumo não encontrado.");
      const nextQty = Math.max(0, Number((toNum(ing.currentQty) + signedDelta).toFixed(3)));
      await tx.ingredient.update({
        where: { id: ing.id },
        data: {
          currentQty: nextQty,
          ...(params.unitCost !== undefined && params.unitCost > 0 ? { costPerUnit: params.unitCost } : {}),
        },
      });
    } else if (params.productId) {
      const prod = await tx.product.findUnique({ where: { id: params.productId } });
      if (!prod) throw new Error("Produto não encontrado.");
      const nextQty = Math.max(0, roundMoney(toNum(prod.stockQty) + signedDelta));
      await tx.product.update({ where: { id: prod.id }, data: { stockQty: nextQty } });
    } else {
      throw new Error("Informe um insumo ou produto.");
    }

    const mv = await tx.stockMovement.create({
      data: {
        ingredientId: params.ingredientId ?? null,
        productId: params.productId ?? null,
        type: params.type,
        qtyDelta: signedDelta,
        unitCost: params.unitCost ?? null,
        reason: params.reason.trim(),
        actorName: params.actorName,
      },
      include: {
        ingredient: { select: { name: true } },
        product: { select: { name: true } },
      },
    });
    return serializeStockMovement(mv);
  });
}
