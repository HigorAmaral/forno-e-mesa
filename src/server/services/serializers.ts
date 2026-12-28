import { prisma, toNum, toNullableNum, toIso } from "../db/prisma.ts";
import type {
  BakeryBatchDto,
  CakeCustomOrderDto,
  CashMovementDto,
  CashSessionDto,
  CategoryDto,
  CourierDto,
  CustomerAddressDto,
  CustomerProfileDto,
  DeliveryZoneDto,
  DiningTableDto,
  FinancialEntryDto,
  IngredientDto,
  ModifierGroupDto,
  OrderDto,
  OrderItemDto,
  OrderReviewDto,
  OrderStatusEventDto,
  ProductDto,
  PromoCouponDto,
  RecipeItemDto,
  SelectedModifierSnapshot,
  ShiftNoteDto,
  SplitPaymentPart,
  StaffRole,
  StaffUserDto,
  StockMovementDto,
  StoreSettingsDto,
  TableReservationDto,
} from "../../lib/types.ts";
import { getLoyaltyTier } from "../../lib/domain/loyalty.ts";

export function serializeStoreSettings(s: {
  id: number;
  storeName: string;
  slogan: string;
  cnpj: string | null;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  logoUrl: string | null;
  bannerUrl: string;
  pixKey: string;
  pixKeyType: string;
  pixMerchantName: string;
  pixMerchantCity: string;
  openingHoursText: string;
  businessHoursJson: string;
  isDeliveryOpen: boolean;
  isPickupOpen: boolean;
  closedMessage: string | null;
  autoAcceptOrders: boolean;
  defaultPrepMinutes: number;
  dailyGoal: unknown;
  defaultServiceFeePct: unknown;
  freeDeliveryAbove: unknown;
  creditCardFeePct: unknown;
  debitCardFeePct: unknown;
  loyaltyPointsPerReal: unknown;
  loyaltyRedeemPoints: number;
  loyaltyRedeemValue: unknown;
  enforceSchedule: boolean;
  autoPrintOrders: boolean;
  printBridgeUrl: string | null;
  notifyEmail: boolean;
  notifyWhatsapp: boolean;
  promoBannerActive: boolean;
  promoBannerText: string | null;
  fiscalProvider: string;
  fiscalEnvironment: string;
  updatedAt: Date;
}): StoreSettingsDto {
  return {
    id: s.id,
    storeName: s.storeName,
    slogan: s.slogan,
    cnpj: s.cnpj,
    phone: s.phone,
    whatsapp: s.whatsapp,
    email: s.email,
    address: s.address,
    city: s.city,
    state: s.state,
    zipCode: s.zipCode,
    logoUrl: s.logoUrl,
    bannerUrl: s.bannerUrl,
    pixKey: s.pixKey,
    pixKeyType: s.pixKeyType,
    pixMerchantName: s.pixMerchantName,
    pixMerchantCity: s.pixMerchantCity,
    openingHoursText: s.openingHoursText,
    businessHoursJson: s.businessHoursJson,
    isDeliveryOpen: s.isDeliveryOpen,
    isPickupOpen: s.isPickupOpen,
    closedMessage: s.closedMessage,
    autoAcceptOrders: s.autoAcceptOrders,
    defaultPrepMinutes: s.defaultPrepMinutes,
    dailyGoal: toNum(s.dailyGoal),
    defaultServiceFeePct: toNum(s.defaultServiceFeePct),
    freeDeliveryAbove: toNum(s.freeDeliveryAbove),
    creditCardFeePct: toNum(s.creditCardFeePct),
    debitCardFeePct: toNum(s.debitCardFeePct),
    loyaltyPointsPerReal: toNum(s.loyaltyPointsPerReal),
    loyaltyRedeemPoints: s.loyaltyRedeemPoints,
    loyaltyRedeemValue: toNum(s.loyaltyRedeemValue),
    enforceSchedule: s.enforceSchedule,
    autoPrintOrders: s.autoPrintOrders,
    printBridgeUrl: s.printBridgeUrl,
    notifyEmail: s.notifyEmail,
    notifyWhatsapp: s.notifyWhatsapp,
    promoBannerActive: s.promoBannerActive,
    promoBannerText: s.promoBannerText,
    fiscalProvider: s.fiscalProvider,
    fiscalEnvironment: s.fiscalEnvironment,
    updatedAt: s.updatedAt.toISOString(),
  };
}

export function serializeModifierGroup(g: {
  id: number;
  productId: number;
  name: string;
  description: string | null;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  options: Array<{
    id: number;
    groupId: number;
    name: string;
    priceDelta: unknown;
    isAvailable: boolean;
    sortOrder: number;
  }>;
}): ModifierGroupDto {
  return {
    id: g.id,
    productId: g.productId,
    name: g.name,
    description: g.description,
    required: g.required,
    minSelect: g.minSelect,
    maxSelect: g.maxSelect,
    sortOrder: g.sortOrder,
    options: g.options.map((o) => ({
      id: o.id,
      groupId: o.groupId,
      name: o.name,
      priceDelta: toNum(o.priceDelta),
      isAvailable: o.isAvailable,
      sortOrder: o.sortOrder,
    })),
  };
}

export function serializeProduct(p: {
  id: number;
  sku: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  price: unknown;
  compareAtPrice: unknown;
  unit: string;
  prepStation: string;
  prepTimeMinutes: number;
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  showInDelivery: boolean;
  showInMenu: boolean;
  trackStock: boolean;
  stockQty: unknown;
  minStockQty: unknown;
  categoryId: number;
  createdAt: Date;
  updatedAt: Date;
  category?: {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    sector: string;
    sortOrder: number;
    isActive: boolean;
  };
  modifierGroups?: Parameters<typeof serializeModifierGroup>[0][];
  recipeItems?: Array<{
    id: number;
    productId: number;
    ingredientId: number;
    qtyRequired: unknown;
    ingredient?: {
      id: number;
      name: string;
      unit: string;
      costPerUnit: unknown;
      currentQty: unknown;
    };
  }>;
}): ProductDto {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    slug: p.slug,
    description: p.description,
    imageUrl: p.imageUrl,
    price: toNum(p.price),
    compareAtPrice: toNullableNum(p.compareAtPrice),
    unit: p.unit,
    prepStation: p.prepStation,
    prepTimeMinutes: p.prepTimeMinutes,
    tags: p.tags ?? [],
    isAvailable: p.isAvailable,
    isFeatured: p.isFeatured,
    showInDelivery: p.showInDelivery,
    showInMenu: p.showInMenu,
    trackStock: p.trackStock,
    stockQty: toNum(p.stockQty),
    minStockQty: toNum(p.minStockQty),
    categoryId: p.categoryId,
    category: p.category ? { ...p.category } : undefined,
    modifierGroups: p.modifierGroups?.map(serializeModifierGroup),
    recipeItems: p.recipeItems?.map(
      (r): RecipeItemDto => ({
        id: r.id,
        productId: r.productId,
        ingredientId: r.ingredientId,
        qtyRequired: toNum(r.qtyRequired),
        ingredient: r.ingredient
          ? {
              id: r.ingredient.id,
              name: r.ingredient.name,
              unit: r.ingredient.unit,
              costPerUnit: toNum(r.ingredient.costPerUnit),
              currentQty: toNum(r.ingredient.currentQty),
            }
          : undefined,
      }),
    ),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export function serializeCategory(c: {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sector: string;
  sortOrder: number;
  isActive: boolean;
  products?: Parameters<typeof serializeProduct>[0][];
}): CategoryDto {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    sector: c.sector,
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    products: c.products?.map(serializeProduct),
  };
}

export function serializeIngredient(i: {
  id: number;
  name: string;
  unit: string;
  currentQty: unknown;
  minQty: unknown;
  costPerUnit: unknown;
  supplierName: string | null;
  updatedAt: Date;
}): IngredientDto {
  return {
    id: i.id,
    name: i.name,
    unit: i.unit,
    currentQty: toNum(i.currentQty),
    minQty: toNum(i.minQty),
    costPerUnit: toNum(i.costPerUnit),
    supplierName: i.supplierName,
    updatedAt: i.updatedAt.toISOString(),
  };
}

export function serializeStockMovement(m: {
  id: number;
  ingredientId: number | null;
  productId: number | null;
  type: string;
  qtyDelta: unknown;
  unitCost: unknown;
  reason: string;
  actorName: string;
  createdAt: Date;
  ingredient?: { name: string } | null;
  product?: { name: string } | null;
}): StockMovementDto {
  return {
    id: m.id,
    ingredientId: m.ingredientId,
    ingredientName: m.ingredient?.name ?? null,
    productId: m.productId,
    productName: m.product?.name ?? null,
    type: m.type,
    qtyDelta: toNum(m.qtyDelta),
    unitCost: toNullableNum(m.unitCost),
    reason: m.reason,
    actorName: m.actorName,
    createdAt: m.createdAt.toISOString(),
  };
}

export function serializeDeliveryZone(z: {
  id: number;
  name: string;
  fee: unknown;
  courierPayout: unknown;
  etaMinutes: number;
  minOrder: unknown;
  isActive: boolean;
  createdAt: Date;
}): DeliveryZoneDto {
  return {
    id: z.id,
    name: z.name,
    fee: toNum(z.fee),
    courierPayout: toNum(z.courierPayout),
    etaMinutes: z.etaMinutes,
    minOrder: toNum(z.minOrder),
    isActive: z.isActive,
    createdAt: z.createdAt.toISOString(),
  };
}

export function serializeCourier(c: {
  id: number;
  name: string;
  phone: string;
  vehicle: string;
  plate: string | null;
  defaultFee: unknown;
  isActive: boolean;
  createdAt: Date;
}): CourierDto {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    vehicle: c.vehicle,
    plate: c.plate,
    defaultFee: toNum(c.defaultFee),
    isActive: c.isActive,
    createdAt: c.createdAt.toISOString(),
  };
}

export function serializeOrderItem(it: {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  prepStation: string;
  qty: unknown;
  unitPrice: unknown;
  modifiersTotal: unknown;
  totalPrice: unknown;
  itemStatus: string;
  notes: string | null;
  modifiersJson: string | null;
}): OrderItemDto {
  let modifiers: SelectedModifierSnapshot[] = [];
  if (it.modifiersJson) {
    try {
      const parsed = JSON.parse(it.modifiersJson);
      if (Array.isArray(parsed)) modifiers = parsed as SelectedModifierSnapshot[];
    } catch {
      modifiers = [];
    }
  }
  return {
    id: it.id,
    orderId: it.orderId,
    productId: it.productId,
    productName: it.productName,
    prepStation: it.prepStation,
    qty: toNum(it.qty),
    unitPrice: toNum(it.unitPrice),
    modifiersTotal: toNum(it.modifiersTotal),
    totalPrice: toNum(it.totalPrice),
    itemStatus: it.itemStatus,
    notes: it.notes,
    modifiers,
  };
}

export function serializeOrderEvent(e: {
  id: number;
  orderId: number;
  status: string;
  label: string;
  actorName: string;
  note: string | null;
  createdAt: Date;
}): OrderStatusEventDto {
  return {
    id: e.id,
    orderId: e.orderId,
    status: e.status,
    label: e.label,
    actorName: e.actorName,
    note: e.note,
    createdAt: e.createdAt.toISOString(),
  };
}

export function serializeReview(r: {
  id: number;
  orderId: number;
  rating: number;
  comment: string | null;
  customerName: string | null;
  replyText: string | null;
  repliedAt: Date | null;
  createdAt: Date;
  order?: { code: string; channel: string } | null;
}): OrderReviewDto {
  return {
    id: r.id,
    orderId: r.orderId,
    orderCode: r.order?.code,
    orderChannel: r.order?.channel,
    rating: r.rating,
    comment: r.comment,
    customerName: r.customerName,
    replyText: r.replyText,
    repliedAt: toIso(r.repliedAt),
    createdAt: r.createdAt.toISOString(),
  };
}

export function serializeOrder(o: {
  id: number;
  code: string;
  clientTxId?: string | null;
  channel: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string | null;
  paymentTiming?: string;
  gatewayProvider?: string | null;
  gatewayPaymentId?: string | null;
  gatewayCheckoutUrl?: string | null;
  gatewayStatus?: string | null;
  pixExpiresAt?: Date | null;
  splitPaymentsJson: string | null;
  pixPayload: string | null;
  subtotal: unknown;
  discount: unknown;
  serviceFee: unknown;
  deliveryFee: unknown;
  total: unknown;
  loyaltyPointsRedeemed: number;
  loyaltyPointsEarned: number;
  tableId: number | null;
  table?: { number: number; name: string } | null;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryStatus: string | null;
  deliveryZoneId: number | null;
  courierId: number | null;
  courierName: string | null;
  courierFee: unknown;
  courierPaid: boolean;
  deliveryZipCode: string | null;
  deliveryAddress: string | null;
  deliveryNumber: string | null;
  deliveryComplement: string | null;
  deliveryNeighborhood: string | null;
  deliveryReference: string | null;
  changeFor: unknown;
  estimatedMinutes: number | null;
  trackingToken: string | null;
  fiscalStatus?: string | null;
  fiscalNumber?: string | null;
  fiscalUrl?: string | null;
  fiscalError?: string | null;
  scheduledFor: string | null;
  couponCode: string | null;
  cancelReason: string | null;
  notes: string | null;
  operatorName: string | null;
  confirmedAt: Date | null;
  readyAt: Date | null;
  dispatchedAt: Date | null;
  deliveredAt: Date | null;
  paidAt: Date | null;
  canceledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  items: Parameters<typeof serializeOrderItem>[0][];
  events?: Parameters<typeof serializeOrderEvent>[0][];
  review?: Parameters<typeof serializeReview>[0] | null;
}): OrderDto {
  let splitPayments: SplitPaymentPart[] = [];
  if (o.splitPaymentsJson) {
    try {
      const parsed = JSON.parse(o.splitPaymentsJson);
      if (Array.isArray(parsed)) splitPayments = parsed as SplitPaymentPart[];
    } catch {
      splitPayments = [];
    }
  }
  return {
    id: o.id,
    code: o.code,
    clientTxId: o.clientTxId ?? null,
    channel: o.channel,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    paymentTiming: o.paymentTiming ?? "ON_DELIVERY",
    gatewayProvider: o.gatewayProvider ?? null,
    gatewayPaymentId: o.gatewayPaymentId ?? null,
    gatewayCheckoutUrl: o.gatewayCheckoutUrl ?? null,
    gatewayStatus: o.gatewayStatus ?? null,
    pixExpiresAt: toIso(o.pixExpiresAt ?? null),
    splitPayments,
    pixPayload: o.pixPayload,
    subtotal: toNum(o.subtotal),
    discount: toNum(o.discount),
    serviceFee: toNum(o.serviceFee),
    deliveryFee: toNum(o.deliveryFee),
    total: toNum(o.total),
    loyaltyPointsRedeemed: o.loyaltyPointsRedeemed,
    loyaltyPointsEarned: o.loyaltyPointsEarned,
    tableId: o.tableId,
    tableNumber: o.table?.number ?? null,
    tableName: o.table?.name ?? null,
    customerId: o.customerId,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    deliveryStatus: o.deliveryStatus,
    deliveryZoneId: o.deliveryZoneId,
    courierId: o.courierId,
    courierName: o.courierName,
    courierFee: toNum(o.courierFee),
    courierPaid: o.courierPaid,
    deliveryZipCode: o.deliveryZipCode,
    deliveryAddress: o.deliveryAddress,
    deliveryNumber: o.deliveryNumber,
    deliveryComplement: o.deliveryComplement,
    deliveryNeighborhood: o.deliveryNeighborhood,
    deliveryReference: o.deliveryReference,
    changeFor: toNullableNum(o.changeFor),
    estimatedMinutes: o.estimatedMinutes,
    trackingToken: o.trackingToken,
    fiscalStatus: o.fiscalStatus ?? null,
    fiscalNumber: o.fiscalNumber ?? null,
    fiscalUrl: o.fiscalUrl ?? null,
    fiscalError: o.fiscalError ?? null,
    scheduledFor: o.scheduledFor,
    couponCode: o.couponCode,
    cancelReason: o.cancelReason,
    notes: o.notes,
    operatorName: o.operatorName,
    confirmedAt: toIso(o.confirmedAt),
    readyAt: toIso(o.readyAt),
    dispatchedAt: toIso(o.dispatchedAt),
    deliveredAt: toIso(o.deliveredAt),
    paidAt: toIso(o.paidAt),
    canceledAt: toIso(o.canceledAt),
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    items: o.items.map(serializeOrderItem),
    events: o.events?.map(serializeOrderEvent),
    review: o.review ? serializeReview(o.review) : null,
  };
}

export function serializeTable(t: {
  id: number;
  number: number;
  name: string;
  area: string;
  capacity: number;
  status: string;
  qrToken: string;
  waiterCalledAt: Date | null;
  billRequestedAt: Date | null;
  orders?: Parameters<typeof serializeOrder>[0][];
}): DiningTableDto {
  return {
    id: t.id,
    number: t.number,
    name: t.name,
    area: t.area,
    capacity: t.capacity,
    status: t.status,
    qrToken: t.qrToken,
    waiterCalledAt: toIso(t.waiterCalledAt),
    billRequestedAt: toIso(t.billRequestedAt),
    activeOrders: t.orders?.map(serializeOrder),
  };
}

export function serializeReservation(r: {
  id: number;
  code: string;
  tableId: number | null;
  table?: { name: string } | null;
  customerName: string;
  customerPhone: string;
  partySize: number;
  reservedFor: string;
  status: string;
  notes: string | null;
  createdAt: Date;
}): TableReservationDto {
  return {
    id: r.id,
    code: r.code,
    tableId: r.tableId,
    tableName: r.table?.name ?? null,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    partySize: r.partySize,
    reservedFor: r.reservedFor,
    status: r.status,
    notes: r.notes,
    createdAt: r.createdAt.toISOString(),
  };
}

export function serializeCustomerAddress(a: {
  id: number;
  customerId: number;
  label: string;
  zipCode: string | null;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  reference: string | null;
  zoneId: number | null;
  isDefault: boolean;
  createdAt: Date;
}): CustomerAddressDto {
  return {
    id: a.id,
    customerId: a.customerId,
    label: a.label,
    zipCode: a.zipCode,
    street: a.street,
    number: a.number,
    complement: a.complement,
    neighborhood: a.neighborhood,
    reference: a.reference,
    zoneId: a.zoneId,
    isDefault: a.isDefault,
    createdAt: a.createdAt.toISOString(),
  };
}

export function serializeCustomer(c: {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  favoriteItem: string | null;
  loyaltyPoints: number;
  totalSpent: unknown;
  visitsCount: number;
  notes: string | null;
  createdAt: Date;
  addresses?: Parameters<typeof serializeCustomerAddress>[0][];
}): CustomerProfileDto {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    favoriteItem: c.favoriteItem,
    loyaltyPoints: c.loyaltyPoints,
    loyaltyTier: getLoyaltyTier(c.loyaltyPoints),
    totalSpent: toNum(c.totalSpent),
    visitsCount: c.visitsCount,
    notes: c.notes,
    addresses: c.addresses?.map(serializeCustomerAddress),
    createdAt: c.createdAt.toISOString(),
  };
}

export function serializeCoupon(c: {
  id: number;
  code: string;
  label: string;
  type: string;
  value: unknown;
  maxDiscount: unknown;
  minOrder: unknown;
  applicableChannel: string;
  firstOrderOnly: boolean;
  maxUses: number | null;
  usageCount: number;
  expiresAt: Date | null;
  isActive: boolean;
  createdAt: Date;
}): PromoCouponDto {
  return {
    id: c.id,
    code: c.code,
    label: c.label,
    type: c.type,
    value: toNum(c.value),
    maxDiscount: toNullableNum(c.maxDiscount),
    minOrder: toNum(c.minOrder),
    applicableChannel: c.applicableChannel,
    firstOrderOnly: c.firstOrderOnly,
    maxUses: c.maxUses,
    usageCount: c.usageCount,
    expiresAt: toIso(c.expiresAt),
    isActive: c.isActive,
    createdAt: c.createdAt.toISOString(),
  };
}

export function serializeBatch(b: {
  id: number;
  productId: number;
  productName: string;
  plannedQty: unknown;
  producedQty: unknown;
  status: string;
  bakeTime: string;
  notes: string | null;
  createdAt: Date;
}): BakeryBatchDto {
  return {
    id: b.id,
    productId: b.productId,
    productName: b.productName,
    plannedQty: toNum(b.plannedQty),
    producedQty: toNum(b.producedQty),
    status: b.status,
    bakeTime: b.bakeTime,
    notes: b.notes,
    createdAt: b.createdAt.toISOString(),
  };
}

export function serializeCakeOrder(c: {
  id: number;
  code: string;
  customerName: string;
  customerPhone: string;
  title: string;
  weightKg: unknown;
  flavor: string;
  filling: string;
  themeNotes: string | null;
  deliveryDate: string;
  deliverySlot: string;
  totalPrice: unknown;
  depositPaid: unknown;
  status: string;
  createdAt: Date;
}): CakeCustomOrderDto {
  return {
    id: c.id,
    code: c.code,
    customerName: c.customerName,
    customerPhone: c.customerPhone,
    title: c.title,
    weightKg: toNum(c.weightKg),
    flavor: c.flavor,
    filling: c.filling,
    themeNotes: c.themeNotes,
    deliveryDate: c.deliveryDate,
    deliverySlot: c.deliverySlot,
    totalPrice: toNum(c.totalPrice),
    depositPaid: toNum(c.depositPaid),
    status: c.status,
    createdAt: c.createdAt.toISOString(),
  };
}

export function serializeCashMovement(m: {
  id: number;
  sessionId: number;
  type: string;
  paymentMethod: string;
  amount: unknown;
  description: string;
  actorName: string;
  createdAt: Date;
}): CashMovementDto {
  return {
    id: m.id,
    sessionId: m.sessionId,
    type: m.type,
    paymentMethod: m.paymentMethod,
    amount: toNum(m.amount),
    description: m.description,
    actorName: m.actorName,
    createdAt: m.createdAt.toISOString(),
  };
}

export function serializeCashSession(s: {
  id: number;
  openedBy: string;
  closedBy: string | null;
  openingAmount: unknown;
  expectedAmount: unknown;
  closingAmount: unknown;
  difference: unknown;
  notes: string | null;
  status: string;
  openedAt: Date;
  closedAt: Date | null;
  movements: Parameters<typeof serializeCashMovement>[0][];
}): CashSessionDto {
  return {
    id: s.id,
    openedBy: s.openedBy,
    closedBy: s.closedBy,
    openingAmount: toNum(s.openingAmount),
    expectedAmount: toNum(s.expectedAmount),
    closingAmount: toNullableNum(s.closingAmount),
    difference: toNullableNum(s.difference),
    notes: s.notes,
    status: s.status,
    openedAt: s.openedAt.toISOString(),
    closedAt: toIso(s.closedAt),
    movements: s.movements.map(serializeCashMovement),
  };
}

export function serializeFinancialEntry(e: {
  id: number;
  type: string;
  category: string;
  description: string;
  counterparty: string | null;
  amount: unknown;
  dueDate: string;
  status: string;
  paymentMethod: string | null;
  paidAt: Date | null;
  notes: string | null;
  createdAt: Date;
}): FinancialEntryDto {
  return {
    id: e.id,
    type: e.type,
    category: e.category,
    description: e.description,
    counterparty: e.counterparty,
    amount: toNum(e.amount),
    dueDate: e.dueDate,
    status: e.status,
    paymentMethod: e.paymentMethod,
    paidAt: toIso(e.paidAt),
    notes: e.notes,
    createdAt: e.createdAt.toISOString(),
  };
}

export function serializeStaffUser(u: {
  id: number;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  pinHash: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}): StaffUserDto {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role as StaffRole,
    isActive: u.isActive,
    hasPin: Boolean(u.pinHash),
    lastLoginAt: toIso(u.lastLoginAt),
    createdAt: u.createdAt.toISOString(),
  };
}

export function serializeShiftNote(n: {
  id: number;
  author: string;
  content: string;
  priority: string;
  isDone: boolean;
  createdAt: Date;
}): ShiftNoteDto {
  return {
    id: n.id,
    author: n.author,
    content: n.content,
    priority: n.priority,
    isDone: n.isDone,
    createdAt: n.createdAt.toISOString(),
  };
}

export async function getOrCreateSettings() {
  const existing = await prisma.storeSettings.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return prisma.storeSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}
