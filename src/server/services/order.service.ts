import { Prisma } from "@prisma/client";
import { prisma, toNum } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import { generateOpaqueToken, safeEqualString } from "../auth/crypto.ts";
import { eventBus } from "../events/bus.ts";
import type { CreateOrderInput } from "../../lib/schemas.ts";
import type { OrderDto, SelectedModifierSnapshot, SplitPaymentPart } from "../../lib/types.ts";
import {
  buildPixBrCode,
  calculateItemTotal,
  calculateLoyaltyPointsEarned,
  calculateOrderTotals,
  computeIngredientDeductions,
  DELIVERY_STATUS_LABELS,
  deriveOrderStatusFromItems,
  estimateDeliveryMinutes,
  evaluateCoupon,
  evaluateStoreOpenStatus,
  isDeliveryTransitionValid,
  missingForMinimumOrder,
  nextDeliveryStatus,
  normalizePhone,
  resolveDeliveryFee,
  roundMoney,
  validateSplitPayments,
  type DeliveryStatus,
  type ItemStatus,
  type OrderStatus,
} from "../../lib/domain/index.ts";
import { getOrCreateSettings, serializeOrder } from "./serializers.ts";
import { notifyOrderStatus } from "./notifications.service.ts";

const ORDER_INCLUDE = {
  table: { select: { number: true, name: true } },
  items: { orderBy: { id: "asc" as const } },
  events: { orderBy: { createdAt: "asc" as const } },
  review: true,
};

function extractNextNumber(code: string | null | undefined, fallbackId: number): number {
  if (code) {
    const match = code.match(/(\d+)$/);
    if (match) return Math.max(Number(match[1]) + 1, fallbackId + 1);
  }
  return fallbackId + 1;
}

async function generateNextOrderCode(tx: Prisma.TransactionClient, attempt = 0): Promise<string> {
  const last = await tx.order.findFirst({
    orderBy: { id: "desc" },
    select: { id: true, code: true },
  });
  const next = (last ? extractNextNumber(last.code, last.id) : 1) + attempt;
  return `PED-${String(next).padStart(4, "0")}`;
}

export async function listOrders(filters?: {
  status?: string;
  channel?: string;
  search?: string;
  take?: number;
}): Promise<OrderDto[]> {
  await ensureSeeded();
  const where: Prisma.OrderWhereInput = {};
  if (filters?.status && filters.status !== "ALL") {
    where.status = filters.status;
  }
  if (filters?.channel && filters.channel !== "ALL") {
    where.channel = filters.channel;
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { code: { contains: q, mode: "insensitive" } },
      { customerName: { contains: q, mode: "insensitive" } },
      { customerPhone: { contains: q } },
    ];
  }

  const rows = await prisma.order.findMany({
    where,
    include: ORDER_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: filters?.take ?? 100,
  });
  return rows.map(serializeOrder);
}

export async function getOrderById(id: number): Promise<OrderDto | null> {
  const row = await prisma.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
  return row ? serializeOrder(row) : null;
}

export async function trackOrderPublic(code: string, token: string): Promise<OrderDto | null> {
  const normalizedCode = code.trim().toUpperCase();
  const row = await prisma.order.findUnique({
    where: { code: normalizedCode },
    include: ORDER_INCLUDE,
  });
  if (!row || !row.trackingToken || !safeEqualString(row.trackingToken, token)) {
    return null;
  }
  return serializeOrder(row);
}

async function applyOrderCashSale(
  tx: Prisma.TransactionClient,
  orderCode: string,
  amount: number,
  paymentMethod: string,
  actorName: string,
) {
  const openSession = await tx.cashRegisterSession.findFirst({
    where: { status: "ABERTO" },
    orderBy: { openedAt: "desc" },
  });
  if (!openSession) return;

  await tx.cashMovement.create({
    data: {
      sessionId: openSession.id,
      type: "VENDA",
      paymentMethod,
      amount,
      description: `Recebimento ${orderCode} (${paymentMethod})`,
      actorName,
    },
  });

  if (paymentMethod === "DINHEIRO") {
    await tx.cashRegisterSession.update({
      where: { id: openSession.id },
      data: { expectedAmount: roundMoney(toNum(openSession.expectedAmount) + amount) },
    });
  }
}

async function reverseOrderInventoryAndBenefits(
  tx: Prisma.TransactionClient,
  order: {
    id: number;
    code: string;
    customerId: number | null;
    couponCode: string | null;
    loyaltyPointsRedeemed: number;
    loyaltyPointsEarned: number;
    paymentStatus: string;
    paymentMethod: string | null;
    splitPaymentsJson: string | null;
    total: unknown;
    items: Array<{ productId: number | null; qty: unknown; productName: string }>;
  },
  actorName: string,
  reason: string,
) {
  const productIds = [...new Set(order.items.map((i) => i.productId).filter((id): id is number => id !== null))];
  const dbProducts = productIds.length
    ? await tx.product.findMany({
        where: { id: { in: productIds } },
        include: { recipeItems: true },
      })
    : [];
  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  // Restore product stock
  for (const item of order.items) {
    if (!item.productId) continue;
    const p = productMap.get(item.productId);
    const qty = toNum(item.qty);
    if (p && p.trackStock && qty > 0) {
      await tx.product.update({
        where: { id: p.id },
        data: { stockQty: roundMoney(toNum(p.stockQty) + qty) },
      });
      await tx.stockMovement.create({
        data: {
          productId: p.id,
          type: "ESTORNO",
          qtyDelta: qty,
          reason: `Estorno pedido ${order.code}: ${reason}`,
          actorName,
        },
      });
    }
  }

  // Restore ingredient stock from recipe
  const recipeRows = dbProducts.flatMap((p) =>
    p.recipeItems.map((r) => ({
      productId: r.productId,
      ingredientId: r.ingredientId,
      qtyRequired: toNum(r.qtyRequired),
    })),
  );
  const restorations = computeIngredientDeductions(
    order.items.map((i) => ({ productId: i.productId, qty: toNum(i.qty) })),
    recipeRows,
  );
  for (const [ingredientId, qty] of restorations.entries()) {
    const ing = await tx.ingredient.findUnique({ where: { id: ingredientId } });
    if (ing) {
      await tx.ingredient.update({
        where: { id: ingredientId },
        data: { currentQty: Number((toNum(ing.currentQty) + qty).toFixed(3)) },
      });
      await tx.stockMovement.create({
        data: {
          ingredientId,
          type: "ESTORNO",
          qtyDelta: qty,
          unitCost: toNum(ing.costPerUnit),
          reason: `Estorno receita ${order.code}: ${reason}`,
          actorName,
        },
      });
    }
  }

  // Restore loyalty points redeemed & revert earned points if paid
  if (order.customerId) {
    const customer = await tx.customerProfile.findUnique({ where: { id: order.customerId } });
    if (customer) {
      const pointDelta = order.loyaltyPointsRedeemed - (order.paymentStatus === "PAGO" ? order.loyaltyPointsEarned : 0);
      const nextPoints = Math.max(0, customer.loyaltyPoints + pointDelta);
      await tx.customerProfile.update({
        where: { id: customer.id },
        data: {
          loyaltyPoints: nextPoints,
          ...(order.paymentStatus === "PAGO"
            ? {
                totalSpent: Math.max(0, roundMoney(toNum(customer.totalSpent) - toNum(order.total))),
                visitsCount: Math.max(0, customer.visitsCount - 1),
              }
            : {}),
        },
      });
    }
  }

  // Revert coupon usageCount
  if (order.couponCode) {
    const coupon = await tx.promoCoupon.findUnique({ where: { code: order.couponCode } });
    if (coupon && coupon.usageCount > 0) {
      await tx.promoCoupon.update({
        where: { id: coupon.id },
        data: { usageCount: { decrement: 1 } },
      });
    }
  }

  // Register cash reversal if order had been paid
  if (order.paymentStatus === "PAGO") {
    const openSession = await tx.cashRegisterSession.findFirst({
      where: { status: "ABERTO" },
      orderBy: { openedAt: "desc" },
    });
    if (openSession) {
      let cashToReverse = 0;
      if (order.paymentMethod === "MISTO" && order.splitPaymentsJson) {
        try {
          const parts = JSON.parse(order.splitPaymentsJson) as SplitPaymentPart[];
          for (const p of parts) {
            await tx.cashMovement.create({
              data: {
                sessionId: openSession.id,
                type: "ESTORNO",
                paymentMethod: p.method,
                amount: p.amount,
                description: `Estorno ${order.code} (${reason})`,
                actorName,
              },
            });
            if (p.method === "DINHEIRO") cashToReverse += p.amount;
          }
        } catch {
          // ignore
        }
      } else {
        const total = toNum(order.total);
        const method = order.paymentMethod ?? "DINHEIRO";
        await tx.cashMovement.create({
          data: {
            sessionId: openSession.id,
            type: "ESTORNO",
            paymentMethod: method,
            amount: total,
            description: `Estorno ${order.code} (${reason})`,
            actorName,
          },
        });
        if (method === "DINHEIRO") cashToReverse += total;
      }

      if (cashToReverse > 0) {
        await tx.cashRegisterSession.update({
          where: { id: openSession.id },
          data: { expectedAmount: Math.max(0, roundMoney(toNum(openSession.expectedAmount) - cashToReverse)) },
        });
      }
    }
  }
}

export async function createOrAppendOrder(
  rawInput: CreateOrderInput,
  opts: {
    isPublic?: boolean;
    customerSessionId?: number | null;
    operatorName?: string | null;
  } = {},
): Promise<OrderDto> {
  await ensureSeeded();

  let input = rawInput;
  const isDeliveryChannel = input.channel === "DELIVERY" || input.channel === "RETIRADA";
  const isPickup = input.channel === "RETIRADA";

  if (opts.isPublic) {
    input = {
      ...input,
      discount: 0,
      redeemLoyaltyPoints: Boolean(opts.customerSessionId && input.redeemLoyaltyPoints),
      customerId: opts.customerSessionId ?? undefined,
      payNow: false,
      applyServiceFee: false,
      splitPayments: undefined,
      clientTxId: undefined,
      offlineCode: undefined,
      offlineCreatedAt: undefined,
    };
  }

  let createdOrUpdated: OrderDto | null = null;
  let deduplicated = false;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      createdOrUpdated = await prisma.$transaction(async (tx) => {
        if (input.clientTxId) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.clientTxId}))`;
          const existingByTx = await tx.order.findFirst({
            where: { clientTxId: input.clientTxId },
            include: ORDER_INCLUDE,
          });
          if (existingByTx) {
            deduplicated = true;
            return serializeOrder(existingByTx);
          }

          const existingAppendEvent = await tx.orderStatusEvent.findFirst({
            where: { note: { contains: `[tx:${input.clientTxId}]` } },
            select: { orderId: true },
          });
          if (existingAppendEvent) {
            const existingOrder = await tx.order.findUnique({
              where: { id: existingAppendEvent.orderId },
              include: ORDER_INCLUDE,
            });
            if (existingOrder) {
              deduplicated = true;
              return serializeOrder(existingOrder);
            }
          }
        }

        const settings = await getOrCreateSettings();
        const serviceFeeRate = toNum(settings.defaultServiceFeePct, 10) / 100;
        const freeAbove = toNum(settings.freeDeliveryAbove, 150);
        const pointsPerReal = toNum(settings.loyaltyPointsPerReal, 0.1);
        const redeemPointsCost = settings.loyaltyRedeemPoints;
        const redeemDiscountVal = toNum(settings.loyaltyRedeemValue, 15);

        if (opts.isPublic && isDeliveryChannel) {
          const manualFlag = isPickup ? settings.isPickupOpen : settings.isDeliveryOpen;
          const evalOpen = evaluateStoreOpenStatus({
            manualOpen: manualFlag,
            businessHoursJson: settings.businessHoursJson,
            closedMessage: settings.closedMessage,
            enforceSchedule: settings.enforceSchedule,
          });
          if (!evalOpen.isOpen) {
            throw new Error(evalOpen.message);
          }
        }

        const productIds = [...new Set(input.items.map((i) => i.productId))];
        const dbProducts = await tx.product.findMany({
          where: { id: { in: productIds } },
          include: {
            recipeItems: true,
            modifierGroups: {
              include: { options: true },
              orderBy: { sortOrder: "asc" },
            },
          },
        });
        const productMap = new Map(dbProducts.map((p) => [p.id, p]));

        // Validate table & QR token
        let table = null;
        if (input.tableNumber && !isDeliveryChannel) {
          table = await tx.diningTable.findUnique({ where: { number: input.tableNumber } });
          if (!table) throw new Error(`Mesa ${input.tableNumber} não encontrada.`);
          if (
            input.channel === "QR_MESA" &&
            (!input.qrToken || !safeEqualString(table.qrToken, input.qrToken))
          ) {
            throw new Error("Token QR da mesa inválido ou expirado.");
          }
        } else if (input.channel === "QR_MESA") {
          throw new Error("Informe o número da mesa e o token QR.");
        }

        // Validate delivery fields & zone
        let deliveryZone = null;
        if (isDeliveryChannel) {
          if (!input.customerName?.trim() && !input.customerId) {
            throw new Error("Informe o nome do cliente para finalizar o pedido.");
          }
          const phoneNorm = normalizePhone(input.customerPhone);
          if (opts.isPublic && phoneNorm.length < 10) {
            throw new Error("Informe um WhatsApp/telefone válido com DDD.");
          }
          if (!isPickup) {
            if (!input.delivery?.zoneId) throw new Error("Selecione o bairro/região de entrega.");
            if (!input.delivery.address?.trim() || input.delivery.address.trim().length < 3) {
              throw new Error("Informe a rua/endereço de entrega.");
            }
            deliveryZone = await tx.deliveryZone.findUnique({ where: { id: input.delivery.zoneId } });
            if (!deliveryZone || !deliveryZone.isActive) {
              throw new Error("Região de entrega indisponível no momento.");
            }
          }
        }

        // Validate products + modifier groups and compute server-authoritative prices
        const preparedItems: Array<{
          productId: number;
          productName: string;
          prepStation: string;
          qty: number;
          unitPrice: number;
          modifiersTotal: number;
          totalPrice: number;
          itemStatus: string;
          notes: string | null;
          modifiersJson: string | null;
        }> = [];

        for (const line of input.items) {
          const p = productMap.get(line.productId);
          if (!p) throw new Error(`Produto #${line.productId} não encontrado.`);
          if (!p.isAvailable && (opts.isPublic || !input.clientTxId)) {
            throw new Error(`${p.name} está indisponível no momento.`);
          }

          const selectedIds = new Set(line.selectedOptionIds ?? []);
          const selectedSnapshots: SelectedModifierSnapshot[] = [];

          for (const group of p.modifierGroups) {
            const chosenInGroup = group.options.filter(
              (o) => selectedIds.has(o.id) && o.isAvailable,
            );
            const minRequired = group.required ? Math.max(1, group.minSelect) : group.minSelect;
            if (chosenInGroup.length < minRequired) {
              throw new Error(
                `Em "${p.name}", selecione ao menos ${minRequired} opção(ões) em "${group.name}".`,
              );
            }
            if (chosenInGroup.length > group.maxSelect) {
              throw new Error(
                `Em "${p.name}", escolha no máximo ${group.maxSelect} opção(ões) em "${group.name}".`,
              );
            }
            for (const opt of chosenInGroup) {
              selectedSnapshots.push({
                groupId: group.id,
                groupName: group.name,
                optionId: opt.id,
                optionName: opt.name,
                priceDelta: toNum(opt.priceDelta),
              });
            }
          }

          const lineCalc = calculateItemTotal({
            qty: line.qty,
            unitPrice: toNum(p.price),
            modifiers: selectedSnapshots.map((s) => ({ priceDelta: s.priceDelta })),
          });

          const startDelivered =
            Boolean(input.payNow) && !isDeliveryChannel && p.prepStation === "BALCAO";

          preparedItems.push({
            productId: p.id,
            productName: p.name,
            prepStation: p.prepStation,
            qty: line.qty,
            unitPrice: lineCalc.unitPrice,
            modifiersTotal: lineCalc.modifiersTotal,
            totalPrice: lineCalc.totalPrice,
            itemStatus: startDelivered ? "ENTREGUE" : "PENDENTE",
            notes: line.notes?.trim() || null,
            modifiersJson: selectedSnapshots.length ? JSON.stringify(selectedSnapshots) : null,
          });
        }

        const rawSubtotal = roundMoney(preparedItems.reduce((s, it) => s + it.totalPrice, 0));

        if (deliveryZone) {
          const minOrder = toNum(deliveryZone.minOrder);
          const missing = missingForMinimumOrder(rawSubtotal, minOrder);
          if (missing > 0) {
            throw new Error(
              `Pedido mínimo para ${deliveryZone.name} é R$ ${minOrder.toFixed(2).replace(".", ",")} (faltam R$ ${missing.toFixed(2).replace(".", ",")}).`,
            );
          }
        }

        const actorName = opts.operatorName ?? input.customerName?.trim() ?? "Cliente";

        // Atomic stock deduction
        for (const line of input.items) {
          const p = productMap.get(line.productId)!;
          if (p.trackStock) {
            const nextQty = Math.max(0, roundMoney(toNum(p.stockQty) - line.qty));
            await tx.product.update({
              where: { id: p.id },
              data: { stockQty: nextQty },
            });
            await tx.stockMovement.create({
              data: {
                productId: p.id,
                type: "VENDA",
                qtyDelta: -line.qty,
                reason: `Baixa automática (${input.channel})`,
                actorName,
              },
            });
          }
        }

        // Atomic recipe ingredient deduction
        const recipeRows = dbProducts.flatMap((p) =>
          p.recipeItems.map((r) => ({
            productId: r.productId,
            ingredientId: r.ingredientId,
            qtyRequired: toNum(r.qtyRequired),
          })),
        );
        const deductions = computeIngredientDeductions(
          input.items.map((i) => ({ productId: i.productId, qty: i.qty })),
          recipeRows,
        );
        for (const [ingredientId, usedQty] of deductions.entries()) {
          const ing = await tx.ingredient.findUnique({ where: { id: ingredientId } });
          if (ing) {
            await tx.ingredient.update({
              where: { id: ingredientId },
              data: { currentQty: Math.max(0, Number((toNum(ing.currentQty) - usedQty).toFixed(3))) },
            });
            await tx.stockMovement.create({
              data: {
                ingredientId,
                type: "VENDA",
                qtyDelta: -usedQty,
                unitCost: toNum(ing.costPerUnit),
                reason: `Consumo ficha técnica (${input.channel})`,
                actorName,
              },
            });
          }
        }

        // Check existing open table order to append items
        const existingTableOrder = table
          ? await tx.order.findFirst({
              where: {
                tableId: table.id,
                status: { notIn: ["CANCELADO"] },
                paymentStatus: { not: "PAGO" },
              },
              include: { items: true },
              orderBy: { createdAt: "desc" },
            })
          : null;

        if (existingTableOrder && table) {
          await tx.orderItem.createMany({
            data: preparedItems.map((it) => ({ ...it, orderId: existingTableOrder.id })),
          });
          const allItems = await tx.orderItem.findMany({ where: { orderId: existingTableOrder.id } });
          const totals = calculateOrderTotals({
            items: allItems.map((i) => ({
              qty: toNum(i.qty),
              unitPrice: toNum(i.unitPrice),
              modifiersTotal: toNum(i.modifiersTotal),
            })),
            discount: toNum(existingTableOrder.discount),
            applyServiceFee: true,
            serviceFeeRate,
          });
          const nextStatus = deriveOrderStatusFromItems(
            allItems.map((i) => i.itemStatus as ItemStatus),
            existingTableOrder.status as OrderStatus,
          );
          const updated = await tx.order.update({
            where: { id: existingTableOrder.id },
            data: {
              subtotal: totals.subtotal,
              discount: totals.discount,
              serviceFee: totals.serviceFee,
              total: totals.total,
              status: nextStatus,
              notes: input.notes
                ? [existingTableOrder.notes, input.notes].filter(Boolean).join(" | ")
                : existingTableOrder.notes,
            },
            include: ORDER_INCLUDE,
          });
          await tx.orderStatusEvent.create({
            data: {
              orderId: updated.id,
              status: nextStatus,
              label: `${preparedItems.length} item(ns) adicionado(s) à comanda`,
              actorName,
              note: input.clientTxId
                ? `[tx:${input.clientTxId}]${input.offlineCode ? ` · Offline ${input.offlineCode}` : ""}`
                : null,
            },
          });
          if (table.status === "LIVRE") {
            await tx.diningTable.update({
              where: { id: table.id },
              data: { status: "OCUPADA" },
            });
          }
          return serializeOrder(updated);
        }

        // Resolve customer profile
        const phoneNormalized = normalizePhone(input.customerPhone);
        let customer = input.customerId
          ? await tx.customerProfile.findUnique({ where: { id: input.customerId } })
          : null;
        if (!customer && phoneNormalized.length >= 10) {
          customer = await tx.customerProfile.findUnique({ where: { phoneNormalized } });
        }

        // Check first-order eligibility for coupon
        const priorOrdersCount = customer
          ? await tx.order.count({ where: { customerId: customer.id, status: { not: "CANCELADO" } } })
          : phoneNormalized.length >= 10
            ? await tx.order.count({ where: { customerPhoneNormalized: phoneNormalized, status: { not: "CANCELADO" } } })
            : 0;
        const isFirstOrder = priorOrdersCount === 0;

        // Loyalty redemption
        let loyaltyDiscount = 0;
        let loyaltyPointsRedeemed = 0;
        if (customer && input.redeemLoyaltyPoints && customer.loyaltyPoints >= redeemPointsCost) {
          loyaltyDiscount = redeemDiscountVal;
          loyaltyPointsRedeemed = redeemPointsCost;
          customer = await tx.customerProfile.update({
            where: { id: customer.id },
            data: { loyaltyPoints: { decrement: redeemPointsCost } },
          });
        }

        // Coupon evaluation
        let appliedCouponCode: string | null = null;
        let couponDiscount = 0;
        let couponFreeDelivery = false;
        const rawCoupon = input.couponCode?.trim().toUpperCase();
        if (rawCoupon) {
          const dbCoupon = await tx.promoCoupon.findUnique({ where: { code: rawCoupon } });
          const evaluation = evaluateCoupon({
            coupon: dbCoupon
              ? {
                  ...dbCoupon,
                  value: toNum(dbCoupon.value),
                  maxDiscount: dbCoupon.maxDiscount !== null ? toNum(dbCoupon.maxDiscount) : null,
                  minOrder: toNum(dbCoupon.minOrder),
                }
              : null,
            subtotal: rawSubtotal,
            channel: input.channel,
            isFirstOrder,
          });
          if (!evaluation.valid) {
            throw new Error(evaluation.error ?? "Cupom inválido.");
          }
          appliedCouponCode = evaluation.code;
          couponDiscount = evaluation.discount;
          couponFreeDelivery = evaluation.freeDelivery;
          await tx.promoCoupon.update({
            where: { id: dbCoupon!.id },
            data: { usageCount: { increment: 1 } },
          });
        }

        const totalDiscount = roundMoney((input.discount ?? 0) + loyaltyDiscount + couponDiscount);
        const preTotals = calculateOrderTotals({
          items: preparedItems.map((it) => ({
            qty: it.qty,
            unitPrice: it.unitPrice,
            modifiersTotal: it.modifiersTotal,
          })),
          discount: totalDiscount,
        });

        const deliveryFee = deliveryZone
          ? couponFreeDelivery
            ? 0
            : resolveDeliveryFee({
                zoneFee: toNum(deliveryZone.fee),
                subtotal: roundMoney(preTotals.subtotal - preTotals.discount),
                freeAbove,
              })
          : 0;

        const applyService =
          !isDeliveryChannel &&
          (input.applyServiceFee ?? (input.channel === "MESA" || input.channel === "QR_MESA"));

        const totals = calculateOrderTotals({
          items: preparedItems.map((it) => ({
            qty: it.qty,
            unitPrice: it.unitPrice,
            modifiersTotal: it.modifiersTotal,
          })),
          discount: totalDiscount,
          applyServiceFee: applyService,
          serviceFeeRate,
          deliveryFee,
        });

        const splitParts = input.splitPayments?.length ? input.splitPayments : null;
        const isPaidNow = Boolean(input.payNow && (input.paymentMethod || splitParts));

        if (isPaidNow && splitParts) {
          const check = validateSplitPayments(totals.total, splitParts);
          if (!check.valid) throw new Error(check.error ?? "Pagamento dividido inválido.");
        }

        const effectivePaymentMethod = splitParts
          ? splitParts.length === 1
            ? splitParts[0].method
            : "MISTO"
          : (input.paymentMethod ?? null);

        const resolvedPaymentTiming = isDeliveryChannel
          ? (input.paymentTiming ?? (effectivePaymentMethod === "PIX" ? "ONLINE" : "ON_DELIVERY"))
          : "ON_DELIVERY";

        if (
          isDeliveryChannel &&
          effectivePaymentMethod === "DINHEIRO" &&
          input.delivery?.changeFor !== undefined &&
          input.delivery.changeFor > 0 &&
          input.delivery.changeFor < totals.total
        ) {
          throw new Error("O valor para troco deve ser maior ou igual ao total do pedido.");
        }

        const code = await generateNextOrderCode(tx, attempt);

        // Delivery orders from public storefront enter AGUARDANDO_CONFIRMACAO unless autoAcceptOrders is ON
        const shouldAwaitConfirm =
          Boolean(opts.isPublic) && isDeliveryChannel && !settings.autoAcceptOrders;

        const initialStatus: OrderStatus = isPaidNow
          ? "ENTREGUE"
          : shouldAwaitConfirm
            ? "AGUARDANDO_CONFIRMACAO"
            : "ABERTO";

        const initialDeliveryStatus: DeliveryStatus | null = isDeliveryChannel
          ? shouldAwaitConfirm
            ? "AGUARDANDO_CONFIRMACAO"
            : "CONFIRMADO"
          : null;

        let pixPayload: string | null = null;
        if (effectivePaymentMethod === "PIX" && totals.total > 0 && settings.pixKey) {
          try {
            pixPayload = buildPixBrCode({
              key: settings.pixKey,
              merchantName: settings.pixMerchantName,
              merchantCity: settings.pixMerchantCity,
              amount: totals.total,
              txid: code.replace(/[^A-Za-z0-9]/g, ""),
              description: `Pedido ${code}`,
            });
          } catch {
            pixPayload = null;
          }
        }

        const isOnlineDirectPix =
          resolvedPaymentTiming === "ONLINE" &&
          effectivePaymentMethod === "PIX" &&
          Boolean(pixPayload);

        const earnedPoints = isPaidNow
          ? calculateLoyaltyPointsEarned(totals.total, pointsPerReal)
          : 0;

        const estMinutes = isDeliveryChannel
          ? estimateDeliveryMinutes({
              prepMinutes: dbProducts.map((p) => p.prepTimeMinutes),
              zoneEtaMinutes: deliveryZone?.etaMinutes,
              isPickup,
              defaultPrepMinutes: settings.defaultPrepMinutes,
            })
          : null;

        const isOfflineSync = Boolean(input.offlineCode || (input.clientTxId && input.offlineCreatedAt));
        const offlineNote = isOfflineSync
          ? [
              input.offlineCode ? `Código provisório ${input.offlineCode}` : null,
              input.offlineCreatedAt
                ? `Emitido offline em ${new Date(input.offlineCreatedAt).toLocaleString("pt-BR")}`
                : null,
              input.clientTxId ? `[tx:${input.clientTxId}]` : null,
            ]
              .filter(Boolean)
              .join(" · ") || null
          : null;

        const created = await tx.order.create({
          data: {
            code,
            clientTxId: input.clientTxId ?? null,
            channel: input.channel,
            status: initialStatus,
            paymentStatus: isPaidNow ? "PAGO" : "PENDENTE",
            paymentMethod: isPaidNow || isDeliveryChannel ? effectivePaymentMethod : null,
            paymentTiming: resolvedPaymentTiming,
            gatewayProvider: isOnlineDirectPix ? "PIX_DIRECT" : null,
            gatewayStatus: resolvedPaymentTiming === "ONLINE" ? "pending" : null,
            pixExpiresAt:
              resolvedPaymentTiming === "ONLINE" && effectivePaymentMethod === "PIX"
                ? new Date(Date.now() + 30 * 60 * 1000)
                : null,
            splitPaymentsJson: splitParts ? JSON.stringify(splitParts) : null,
            pixPayload,
            subtotal: totals.subtotal,
            discount: totals.discount,
            serviceFee: totals.serviceFee,
            deliveryFee: totals.deliveryFee,
            total: totals.total,
            loyaltyPointsRedeemed,
            loyaltyPointsEarned: earnedPoints,
            tableId: table?.id ?? null,
            customerId: customer?.id ?? null,
            customerName:
              input.customerName?.trim() ||
              customer?.name ||
              (table ? `${table.name}${input.channel === "QR_MESA" ? " (QR)" : ""}` : "Cliente Balcão"),
            customerPhone: input.customerPhone?.trim() || customer?.phone || null,
            customerPhoneNormalized: phoneNormalized || customer?.phoneNormalized || null,
            deliveryStatus: initialDeliveryStatus,
            deliveryZoneId: deliveryZone?.id ?? null,
            courierFee: deliveryZone ? toNum(deliveryZone.courierPayout) : 0,
            deliveryZipCode: isPickup ? null : input.delivery?.zipCode?.trim() || null,
            deliveryAddress: isPickup ? null : input.delivery?.address?.trim() || null,
            deliveryNumber: isPickup ? null : input.delivery?.number?.trim() || null,
            deliveryComplement: isPickup ? null : input.delivery?.complement?.trim() || null,
            deliveryNeighborhood: isPickup
              ? null
              : input.delivery?.neighborhood?.trim() || deliveryZone?.name || null,
            deliveryReference: input.delivery?.reference?.trim() || null,
            changeFor:
              effectivePaymentMethod === "DINHEIRO" && input.delivery?.changeFor
                ? input.delivery.changeFor
                : null,
            estimatedMinutes: estMinutes,
            trackingToken: isDeliveryChannel ? generateOpaqueToken(9) : null,
            scheduledFor: input.scheduledFor?.trim() || null,
            couponCode: appliedCouponCode,
            notes: input.notes?.trim() || null,
            operatorName: opts.operatorName ?? null,
            confirmedAt: isDeliveryChannel && !shouldAwaitConfirm ? new Date() : null,
            paidAt: isPaidNow ? new Date() : null,
            deliveredAt: isPaidNow && !isDeliveryChannel ? new Date() : null,
            items: { create: preparedItems },
            events: {
              create: {
                status: initialDeliveryStatus ?? initialStatus,
                label: isOfflineSync
                  ? isPaidNow
                    ? "Venda PDV offline sincronizada"
                    : "Pedido PDV offline sincronizado"
                  : shouldAwaitConfirm
                    ? "Pedido recebido — aguardando confirmação da loja"
                    : isPaidNow
                      ? "Venda concluída no PDV"
                      : "Pedido confirmado e enviado para preparo",
                actorName,
                note: offlineNote,
              },
            },
          },
          include: ORDER_INCLUDE,
        });

        if (table) {
          await tx.diningTable.update({
            where: { id: table.id },
            data: {
              status: isPaidNow ? "LIVRE" : "OCUPADA",
              ...(isPaidNow ? { waiterCalledAt: null, billRequestedAt: null } : {}),
            },
          });
        }

        if (isPaidNow) {
          if (splitParts) {
            for (const part of splitParts) {
              await applyOrderCashSale(tx, created.code, part.amount, part.method, actorName);
            }
          } else if (effectivePaymentMethod && effectivePaymentMethod !== "MISTO") {
            await applyOrderCashSale(tx, created.code, totals.total, effectivePaymentMethod, actorName);
          }

          if (customer && earnedPoints >= 0) {
            await tx.customerProfile.update({
              where: { id: customer.id },
              data: {
                loyaltyPoints: { increment: earnedPoints },
                totalSpent: { increment: totals.total },
                visitsCount: { increment: 1 },
              },
            });
          }
        }

        return serializeOrder(created);
      });
      break;
    } catch (err) {
      lastError = err;
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        if (attempt < 2) {
          continue;
        }
        if (input.clientTxId) {
          const existing = await prisma.order.findFirst({
            where: { clientTxId: input.clientTxId },
            include: ORDER_INCLUDE,
          });
          if (existing) {
            deduplicated = true;
            createdOrUpdated = serializeOrder(existing);
            break;
          }
        }
      }
      throw err;
    }
  }

  if (!createdOrUpdated) {
    throw lastError instanceof Error ? lastError : new Error("Falha ao registrar pedido.");
  }

  if (!deduplicated) {
    eventBus.publish({
      type: "order.created",
      orderCode: createdOrUpdated.code,
      channel: createdOrUpdated.channel,
      tableNumber: createdOrUpdated.tableNumber ?? undefined,
      summary: `${createdOrUpdated.code} (${createdOrUpdated.customerName ?? "Cliente"})`,
    });
  }

  return createdOrUpdated;
}

export async function acceptOrder(orderId: number, actorName: string): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new Error("Pedido não encontrado.");
    if (order.status === "CANCELADO") throw new Error("Pedido cancelado.");

    const isDelivery = order.channel === "DELIVERY" || order.channel === "RETIRADA";
    const row = await tx.order.update({
      where: { id: orderId },
      data: {
        status: "ABERTO",
        ...(isDelivery ? { deliveryStatus: "CONFIRMADO" } : {}),
        confirmedAt: new Date(),
        operatorName: actorName,
      },
      include: ORDER_INCLUDE,
    });
    await tx.orderStatusEvent.create({
      data: {
        orderId,
        status: isDelivery ? "CONFIRMADO" : "ABERTO",
        label: "Pedido aceito pela loja",
        actorName,
      },
    });
    return serializeOrder(row);
  });

  eventBus.publish({ type: "order.updated", orderCode: updated.code, channel: updated.channel });
  if (updated.deliveryStatus) {
    void notifyOrderStatus({
      orderCode: updated.code,
      status: updated.deliveryStatus as DeliveryStatus,
      customerName: updated.customerName,
      customerPhone: updated.customerPhone,
      courierName: updated.courierName,
      trackingUrl: updated.trackingToken ? `/acompanhar/${updated.code}?token=${encodeURIComponent(updated.trackingToken)}` : null,
    });
  }
  return updated;
}

export async function cancelOrRejectOrder(
  orderId: number,
  actorName: string,
  reason = "Cancelado pelo operador",
  isReject = false,
): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new Error("Pedido não encontrado.");
    if (order.status === "CANCELADO") throw new Error("Este pedido já está cancelado.");

    await reverseOrderInventoryAndBenefits(tx, order, actorName, reason);

    await tx.orderItem.updateMany({
      where: { orderId },
      data: { itemStatus: "CANCELADO" },
    });

    const row = await tx.order.update({
      where: { id: orderId },
      data: {
        status: "CANCELADO",
        paymentStatus: order.paymentStatus === "PAGO" ? "ESTORNADO" : order.paymentStatus,
        ...(order.deliveryStatus ? { deliveryStatus: "CANCELADO" } : {}),
        cancelReason: reason,
        canceledAt: new Date(),
        operatorName: actorName,
      },
      include: ORDER_INCLUDE,
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId,
        status: "CANCELADO",
        label: isReject ? `Pedido recusado: ${reason}` : `Pedido cancelado: ${reason}`,
        actorName,
        note: reason,
      },
    });

    if (order.tableId) {
      const remaining = await tx.order.count({
        where: {
          tableId: order.tableId,
          status: { notIn: ["CANCELADO"] },
          paymentStatus: { not: "PAGO" },
        },
      });
      if (remaining === 0) {
        await tx.diningTable.update({
          where: { id: order.tableId },
          data: { status: "LIVRE", waiterCalledAt: null, billRequestedAt: null },
        });
      }
    }

    return serializeOrder(row);
  });

  eventBus.publish({ type: "order.canceled", orderCode: updated.code, channel: updated.channel });
  return updated;
}

export async function updateDeliveryOrder(
  orderId: number,
  params: {
    deliveryStatus?: DeliveryStatus;
    advance?: boolean;
    courierId?: number | null;
    courierName?: string;
  },
  actorName: string,
): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new Error("Pedido não encontrado.");
    if (order.channel !== "DELIVERY" && order.channel !== "RETIRADA") {
      throw new Error("Este pedido não é de Delivery ou Retirada.");
    }
    const isPickup = order.channel === "RETIRADA";
    const current = (order.deliveryStatus ?? "AGUARDANDO_CONFIRMACAO") as DeliveryStatus;
    if (current === "ENTREGUE" || current === "CANCELADO") {
      throw new Error("Pedido já finalizado.");
    }

    const target: DeliveryStatus | null = params.advance
      ? nextDeliveryStatus(current, isPickup)
      : (params.deliveryStatus ?? null);

    let resolvedCourierId = order.courierId;
    let resolvedCourierName = params.courierName?.trim() || order.courierName || null;
    let resolvedCourierFee = toNum(order.courierFee);

    if (params.courierId) {
      const courier = await tx.courier.findUnique({ where: { id: params.courierId } });
      if (!courier) throw new Error("Entregador não encontrado.");
      resolvedCourierId = courier.id;
      resolvedCourierName = courier.name;
      if (resolvedCourierFee <= 0) {
        resolvedCourierFee = toNum(courier.defaultFee);
      }
    }

    if (!target) {
      const row = await tx.order.update({
        where: { id: orderId },
        data: { courierId: resolvedCourierId, courierName: resolvedCourierName, courierFee: resolvedCourierFee },
        include: ORDER_INCLUDE,
      });
      return serializeOrder(row);
    }

    if (!isDeliveryTransitionValid(current, target, isPickup)) {
      throw new Error(`Transição inválida de "${current}" para "${target}".`);
    }

    if (target === "SAIU_ENTREGA" && !resolvedCourierName) {
      throw new Error("Selecione ou informe o entregador antes de despachar.");
    }

    const data: Prisma.OrderUpdateInput = {
      deliveryStatus: target,
      courier: resolvedCourierId ? { connect: { id: resolvedCourierId } } : undefined,
      courierName: resolvedCourierName,
      courierFee: resolvedCourierFee,
      operatorName: actorName,
    };

    if (target === "CONFIRMADO") {
      data.confirmedAt = new Date();
      data.status = "ABERTO";
    } else if (target === "EM_PREPARO") {
      await tx.orderItem.updateMany({
        where: { orderId, itemStatus: "PENDENTE" },
        data: { itemStatus: "PREPARANDO" },
      });
      data.status = "EM_PREPARO";
    } else if (target === "PRONTO") {
      await tx.orderItem.updateMany({
        where: { orderId, itemStatus: { in: ["PENDENTE", "PREPARANDO"] } },
        data: { itemStatus: "PRONTO" },
      });
      data.readyAt = new Date();
      data.status = "PRONTO";
    } else if (target === "SAIU_ENTREGA") {
      await tx.orderItem.updateMany({
        where: { orderId, itemStatus: { in: ["PENDENTE", "PREPARANDO"] } },
        data: { itemStatus: "PRONTO" },
      });
      data.dispatchedAt = new Date();
      data.status = "PRONTO";
    } else if (target === "ENTREGUE") {
      await tx.orderItem.updateMany({
        where: { orderId, itemStatus: { not: "CANCELADO" } },
        data: { itemStatus: "ENTREGUE" },
      });
      data.deliveredAt = new Date();
      data.status = "ENTREGUE";
    }

    const row = await tx.order.update({ where: { id: orderId }, data, include: ORDER_INCLUDE });
    await tx.orderStatusEvent.create({
      data: {
        orderId,
        status: target,
        label:
          target === "SAIU_ENTREGA" && resolvedCourierName
            ? `Saiu para entrega com ${resolvedCourierName}`
            : DELIVERY_STATUS_LABELS[target],
        actorName,
      },
    });
    return serializeOrder(row);
  });

  eventBus.publish({ type: "order.updated", orderCode: updated.code, channel: updated.channel });
  return updated;
}

export async function checkoutOrder(
  orderId: number,
  params: {
    paymentMethod: "DINHEIRO" | "PIX" | "CREDITO" | "DEBITO" | "VALE_REFEICAO" | "MISTO";
    splitPayments?: SplitPaymentPart[];
    discount?: number;
    applyServiceFee?: boolean;
  },
  actorName: string,
): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new Error("Pedido não encontrado.");
    if (order.paymentStatus === "PAGO") throw new Error("Este pedido já foi pago.");
    if (order.status === "CANCELADO") throw new Error("Pedido cancelado não pode ser cobrado.");

    const settings = await getOrCreateSettings();
    const serviceFeeRate = toNum(settings.defaultServiceFeePct, 10) / 100;
    const pointsPerReal = toNum(settings.loyaltyPointsPerReal, 0.1);
    const isDelivery = order.channel === "DELIVERY" || order.channel === "RETIRADA";

    const totals = calculateOrderTotals({
      items: order.items
        .filter((i) => i.itemStatus !== "CANCELADO")
        .map((i) => ({
          qty: toNum(i.qty),
          unitPrice: toNum(i.unitPrice),
          modifiersTotal: toNum(i.modifiersTotal),
        })),
      discount: params.discount ?? toNum(order.discount),
      applyServiceFee:
        !isDelivery &&
        (params.applyServiceFee ?? (order.channel === "MESA" || order.channel === "QR_MESA")),
      serviceFeeRate,
      deliveryFee: toNum(order.deliveryFee),
    });

    const splitParts = params.splitPayments?.length ? params.splitPayments : null;
    if (splitParts) {
      const check = validateSplitPayments(totals.total, splitParts);
      if (!check.valid) throw new Error(check.error ?? "Pagamento dividido inválido.");
    } else if (params.paymentMethod === "MISTO") {
      throw new Error("Informe as parcelas para pagamento misto.");
    }

    const effectiveMethod = splitParts
      ? splitParts.length === 1
        ? splitParts[0].method
        : "MISTO"
      : params.paymentMethod;

    const earnedPoints = order.customerId
      ? calculateLoyaltyPointsEarned(totals.total, pointsPerReal)
      : 0;

    const deliveryActive =
      isDelivery && order.deliveryStatus !== "ENTREGUE" && order.deliveryStatus !== "CANCELADO";

    const row = await tx.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: "PAGO",
        paymentMethod: effectiveMethod,
        splitPaymentsJson: splitParts ? JSON.stringify(splitParts) : null,
        subtotal: totals.subtotal,
        discount: totals.discount,
        serviceFee: totals.serviceFee,
        total: totals.total,
        loyaltyPointsEarned: earnedPoints,
        status: deliveryActive ? order.status : "ENTREGUE",
        paidAt: new Date(),
        ...(deliveryActive ? {} : { deliveredAt: order.deliveredAt ?? new Date() }),
        operatorName: actorName,
      },
      include: ORDER_INCLUDE,
    });

    if (!deliveryActive) {
      await tx.orderItem.updateMany({
        where: { orderId, itemStatus: { not: "CANCELADO" } },
        data: { itemStatus: "ENTREGUE" },
      });
    }

    if (order.tableId) {
      await tx.diningTable.update({
        where: { id: order.tableId },
        data: { status: "LIVRE", waiterCalledAt: null, billRequestedAt: null },
      });
    }

    if (splitParts) {
      for (const part of splitParts) {
        await applyOrderCashSale(tx, row.code, part.amount, part.method, actorName);
      }
    } else if (effectiveMethod !== "MISTO") {
      await applyOrderCashSale(tx, row.code, totals.total, effectiveMethod, actorName);
    }

    if (order.customerId) {
      await tx.customerProfile.update({
        where: { id: order.customerId },
        data: {
          loyaltyPoints: { increment: earnedPoints },
          totalSpent: { increment: totals.total },
          visitsCount: { increment: 1 },
        },
      });
    }

    await tx.orderStatusEvent.create({
      data: {
        orderId,
        status: "PAGO",
        label: `Pagamento confirmado (${effectiveMethod})`,
        actorName,
      },
    });

    return serializeOrder(row);
  });

  eventBus.publish({ type: "order.paid", orderCode: updated.code, channel: updated.channel });
  return updated;
}

export async function transferTableOrder(
  orderId: number,
  targetTableNumber: number,
  actorName: string,
): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new Error("Pedido não encontrado.");
    if (order.status === "CANCELADO" || order.paymentStatus === "PAGO") {
      throw new Error("Apenas comandas abertas podem ser transferidas.");
    }
    const targetTable = await tx.diningTable.findUnique({ where: { number: targetTableNumber } });
    if (!targetTable) throw new Error(`Mesa ${targetTableNumber} não encontrada.`);
    if (targetTable.id === order.tableId) throw new Error("O pedido já está nessa mesa.");

    const conflict = await tx.order.findFirst({
      where: {
        tableId: targetTable.id,
        status: { not: "CANCELADO" },
        paymentStatus: { not: "PAGO" },
      },
    });
    if (conflict) {
      throw new Error(`${targetTable.name} já possui a comanda aberta ${conflict.code}.`);
    }

    const prevTableId = order.tableId;
    const row = await tx.order.update({
      where: { id: orderId },
      data: { tableId: targetTable.id, channel: "MESA", customerName: targetTable.name },
      include: ORDER_INCLUDE,
    });
    await tx.diningTable.update({ where: { id: targetTable.id }, data: { status: "OCUPADA" } });
    if (prevTableId) {
      await tx.diningTable.update({
        where: { id: prevTableId },
        data: { status: "LIVRE", waiterCalledAt: null, billRequestedAt: null },
      });
    }
    await tx.orderStatusEvent.create({
      data: {
        orderId,
        status: row.status,
        label: `Comanda transferida para ${targetTable.name}`,
        actorName,
      },
    });
    return serializeOrder(row);
  });

  eventBus.publish({ type: "table.updated", orderCode: updated.code, tableNumber: targetTableNumber });
  return updated;
}

export async function updateOrderItemStatus(
  orderId: number,
  itemId: number,
  itemStatus: ItemStatus,
  actorName: string,
): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.findFirst({ where: { id: itemId, orderId } });
    if (!item) throw new Error("Item não encontrado no pedido.");

    await tx.orderItem.update({ where: { id: itemId }, data: { itemStatus } });

    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new Error("Pedido não encontrado.");

    const derived = deriveOrderStatusFromItems(
      order.items.map((i) => i.itemStatus as ItemStatus),
      order.status as OrderStatus,
    );

    const data: Prisma.OrderUpdateInput = { status: derived };
    if (order.deliveryStatus && ["AGUARDANDO_CONFIRMACAO", "CONFIRMADO", "EM_PREPARO"].includes(order.deliveryStatus)) {
      if (derived === "PRONTO" || derived === "ENTREGUE") {
        data.deliveryStatus = "PRONTO";
        data.readyAt = new Date();
      } else if (derived === "EM_PREPARO") {
        data.deliveryStatus = "EM_PREPARO";
      }
    }

    const row = await tx.order.update({ where: { id: orderId }, data, include: ORDER_INCLUDE });
    if (itemStatus === "PRONTO") {
      await tx.orderStatusEvent.create({
        data: { orderId, status: derived, label: `${item.productName} pronto`, actorName },
      });
    }
    return serializeOrder(row);
  });

  eventBus.publish({ type: "kds.updated", orderCode: updated.code, channel: updated.channel });
  return updated;
}

export async function completeOrderKds(orderId: number, actorName: string): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new Error("Pedido não encontrado.");

    await tx.orderItem.updateMany({
      where: { orderId, itemStatus: { in: ["PENDENTE", "PREPARANDO"] } },
      data: { itemStatus: "PRONTO" },
    });

    const data: Prisma.OrderUpdateInput = { status: "PRONTO", readyAt: new Date() };
    if (order.deliveryStatus && ["AGUARDANDO_CONFIRMACAO", "CONFIRMADO", "EM_PREPARO"].includes(order.deliveryStatus)) {
      data.deliveryStatus = "PRONTO";
    }

    const row = await tx.order.update({ where: { id: orderId }, data, include: ORDER_INCLUDE });
    await tx.orderStatusEvent.create({
      data: { orderId, status: "PRONTO", label: "Todos os itens finalizados no KDS", actorName },
    });
    return serializeOrder(row);
  });

  eventBus.publish({ type: "kds.updated", orderCode: updated.code, channel: updated.channel });
  return updated;
}
