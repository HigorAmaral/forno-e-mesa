export type StaffRole = "ADMIN" | "GERENTE" | "CAIXA" | "GARCOM" | "COZINHA";

export type SectorType =
  | "PADARIA"
  | "CONFEITARIA"
  | "RESTAURANTE"
  | "BEBIDAS"
  | "COMBOS";

export type PrepStation = "BALCAO" | "FORNO" | "CONFEITARIA" | "COZINHA" | "BAR";

export type ProductUnit = "UN" | "KG" | "FATIA" | "PORCAO" | "COMBO";

export interface OperatorSessionDto {
  userId: number;
  name: string;
  email: string;
  role: StaffRole;
}

export interface CustomerSessionDto {
  customerId: number;
  name: string;
  phone: string;
}

export interface StoreSettingsDto {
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
  dailyGoal: number;
  defaultServiceFeePct: number;
  freeDeliveryAbove: number;
  creditCardFeePct: number;
  debitCardFeePct: number;
  loyaltyPointsPerReal: number;
  loyaltyRedeemPoints: number;
  loyaltyRedeemValue: number;
  enforceSchedule: boolean;
  autoPrintOrders: boolean;
  printBridgeUrl: string | null;
  notifyEmail: boolean;
  notifyWhatsapp: boolean;
  promoBannerActive: boolean;
  promoBannerText: string | null;
  fiscalProvider: string;
  fiscalEnvironment: string;
  updatedAt: string;
}

export interface ModifierOptionDto {
  id: number;
  groupId: number;
  name: string;
  priceDelta: number;
  isAvailable: boolean;
  sortOrder: number;
}

export interface ModifierGroupDto {
  id: number;
  productId: number;
  name: string;
  description: string | null;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  options: ModifierOptionDto[];
}

export interface SelectedModifierSnapshot {
  groupId: number;
  groupName: string;
  optionId: number;
  optionName: string;
  priceDelta: number;
}

export interface RecipeItemDto {
  id: number;
  productId: number;
  ingredientId: number;
  qtyRequired: number;
  ingredient?: {
    id: number;
    name: string;
    unit: string;
    costPerUnit: number;
    currentQty: number;
  };
}

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sector: string;
  sortOrder: number;
  isActive: boolean;
  products?: ProductDto[];
}

export interface ProductDto {
  id: number;
  sku: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  price: number;
  compareAtPrice: number | null;
  unit: string;
  prepStation: string;
  prepTimeMinutes: number;
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  showInDelivery: boolean;
  showInMenu: boolean;
  trackStock: boolean;
  stockQty: number;
  minStockQty: number;
  categoryId: number;
  category?: CategoryDto;
  modifierGroups?: ModifierGroupDto[];
  recipeItems?: RecipeItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface IngredientDto {
  id: number;
  name: string;
  unit: string;
  currentQty: number;
  minQty: number;
  costPerUnit: number;
  supplierName: string | null;
  updatedAt: string;
}

export interface StockMovementDto {
  id: number;
  ingredientId: number | null;
  ingredientName?: string | null;
  productId: number | null;
  productName?: string | null;
  type: string;
  qtyDelta: number;
  unitCost: number | null;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface DeliveryZoneDto {
  id: number;
  name: string;
  fee: number;
  courierPayout: number;
  etaMinutes: number;
  minOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface CourierDto {
  id: number;
  name: string;
  phone: string;
  vehicle: string;
  plate: string | null;
  defaultFee: number;
  isActive: boolean;
  createdAt: string;
}

export interface SplitPaymentPart {
  method: "DINHEIRO" | "PIX" | "CREDITO" | "DEBITO" | "VALE_REFEICAO";
  amount: number;
}

export interface OrderItemDto {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  prepStation: string;
  qty: number;
  unitPrice: number;
  modifiersTotal: number;
  totalPrice: number;
  itemStatus: string;
  notes: string | null;
  modifiers: SelectedModifierSnapshot[];
}

export interface OrderStatusEventDto {
  id: number;
  orderId: number;
  status: string;
  label: string;
  actorName: string;
  note: string | null;
  createdAt: string;
}

export interface OrderReviewDto {
  id: number;
  orderId: number;
  orderCode?: string;
  orderChannel?: string;
  rating: number;
  comment: string | null;
  customerName: string | null;
  replyText: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface OrderDto {
  id: number;
  code: string;
  clientTxId?: string | null;
  channel: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string | null;
  paymentTiming: string;
  gatewayProvider: string | null;
  gatewayPaymentId: string | null;
  gatewayCheckoutUrl: string | null;
  gatewayStatus: string | null;
  pixExpiresAt: string | null;
  splitPayments: SplitPaymentPart[];
  pixPayload: string | null;
  subtotal: number;
  discount: number;
  serviceFee: number;
  deliveryFee: number;
  total: number;
  loyaltyPointsRedeemed: number;
  loyaltyPointsEarned: number;
  tableId: number | null;
  tableNumber?: number | null;
  tableName?: string | null;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryStatus: string | null;
  deliveryZoneId: number | null;
  courierId: number | null;
  courierName: string | null;
  courierFee: number;
  courierPaid: boolean;
  deliveryZipCode: string | null;
  deliveryAddress: string | null;
  deliveryNumber: string | null;
  deliveryComplement: string | null;
  deliveryNeighborhood: string | null;
  deliveryReference: string | null;
  changeFor: number | null;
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
  confirmedAt: string | null;
  readyAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  paidAt: string | null;
  canceledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
  events?: OrderStatusEventDto[];
  review?: OrderReviewDto | null;
}

export interface DiningTableDto {
  id: number;
  number: number;
  name: string;
  area: string;
  capacity: number;
  status: string;
  qrToken: string;
  waiterCalledAt: string | null;
  billRequestedAt: string | null;
  activeOrders?: OrderDto[];
}

export interface TableReservationDto {
  id: number;
  code: string;
  tableId: number | null;
  tableName?: string | null;
  customerName: string;
  customerPhone: string;
  partySize: number;
  reservedFor: string;
  status: string;
  notes: string | null;
  createdAt: string;
}

export interface CustomerAddressDto {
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
  createdAt: string;
}

export interface CustomerProfileDto {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  favoriteItem: string | null;
  loyaltyPoints: number;
  loyaltyTier: "BRONZE" | "PRATA" | "OURO" | "DIAMANTE";
  totalSpent: number;
  visitsCount: number;
  notes: string | null;
  addresses?: CustomerAddressDto[];
  createdAt: string;
}

export interface PromoCouponDto {
  id: number;
  code: string;
  label: string;
  type: string;
  value: number;
  maxDiscount: number | null;
  minOrder: number;
  applicableChannel: string;
  firstOrderOnly: boolean;
  maxUses: number | null;
  usageCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface BakeryBatchDto {
  id: number;
  productId: number;
  productName: string;
  plannedQty: number;
  producedQty: number;
  status: string;
  bakeTime: string;
  notes: string | null;
  createdAt: string;
}

export interface CakeCustomOrderDto {
  id: number;
  code: string;
  customerName: string;
  customerPhone: string;
  title: string;
  weightKg: number;
  flavor: string;
  filling: string;
  themeNotes: string | null;
  deliveryDate: string;
  deliverySlot: string;
  totalPrice: number;
  depositPaid: number;
  status: string;
  createdAt: string;
}

export interface CashMovementDto {
  id: number;
  sessionId: number;
  type: string;
  paymentMethod: string;
  amount: number;
  description: string;
  actorName: string;
  createdAt: string;
}

export interface CashSessionDto {
  id: number;
  openedBy: string;
  closedBy: string | null;
  openingAmount: number;
  expectedAmount: number;
  closingAmount: number | null;
  difference: number | null;
  notes: string | null;
  status: string;
  openedAt: string;
  closedAt: string | null;
  movements: CashMovementDto[];
}

export interface FinancialEntryDto {
  id: number;
  type: string;
  category: string;
  description: string;
  counterparty: string | null;
  amount: number;
  dueDate: string;
  status: string;
  paymentMethod: string | null;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface StaffUserDto {
  id: number;
  name: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  hasPin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ShiftNoteDto {
  id: number;
  author: string;
  content: string;
  priority: string;
  isDone: boolean;
  createdAt: string;
}

export interface AuditLogDto {
  id: number;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string | null;
  entityId: string | null;
  details: string | null;
  createdAt: string;
}

export interface CourierSettlementSummary {
  courierId: number;
  courierName: string;
  phone: string;
  vehicle: string;
  pendingOrdersCount: number;
  pendingTotal: number;
  paidTotal: number;
  orderIds: number[];
}

export type PaymentTiming = "ONLINE" | "ON_DELIVERY";

export interface PaymentGatewayStatusDto {
  provider: "MERCADO_PAGO" | "PIX_DIRECT";
  configured: boolean;
  mode: "PRODUCTION" | "SANDBOX" | "DIRECT_ONLY";
  onlineCardEnabled: boolean;
  webhookSecretConfigured: boolean;
}

export interface PixQrPayloadDto {
  pixPayload: string;
  qrDataUrl: string | null;
  merchantName: string;
  pixKey: string;
  amount: number;
  generatedOffline?: boolean;
}

export interface StorefrontPublicPayload {
  storeSettings: StoreSettingsDto;
  paymentGateway?: PaymentGatewayStatusDto;
  openStatus: {
    isOpen: boolean;
    reason: "OPEN" | "MANUAL_PAUSE" | "OUTSIDE_HOURS";
    message: string;
    nextOpeningText: string | null;
  };
  categories: CategoryDto[];
  zones: DeliveryZoneDto[];
  coupons: PromoCouponDto[];
  averageRating: number;
  reviewsCount: number;
  recentReviews: OrderReviewDto[];
  ovenNow: Array<{ productId: number; name: string; status: string; bakeTime: string }>;
}

export interface DashboardSnapshotDto {
  storeSettings: StoreSettingsDto;
  metrics: {
    revenueToday: number;
    paidCount: number;
    avgTicket: number;
    activeOrdersCount: number;
    awaitingConfirmCount: number;
    activeDeliveriesCount: number;
    occupiedTables: number;
    totalTables: number;
    waiterCallsCount: number;
    billRequestsCount: number;
    kdsPendingCount: number;
    lowStockCount: number;
    activeCakeOrders: number;
    averageRating: number;
    reviewsCount: number;
  };
  salesByHour: number[];
  channelBreakdown: Array<{ channel: string; count: number; total: number }>;
  paymentBreakdown: Array<{ method: string; count: number; total: number }>;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
  lowIngredients: IngredientDto[];
  lowProducts: Array<{ id: number; name: string; stockQty: number; minStockQty: number; unit: string }>;
  shiftNotes: ShiftNoteDto[];
  awaitingOrders: OrderDto[];
  waiterTables: Array<{ id: number; number: number; name: string; waiterCalledAt: string | null; billRequestedAt: string | null }>;
}

export interface PdvOfflineSnapshotDto {
  categories: CategoryDto[];
  products: ProductDto[];
  tables: DiningTableDto[];
  customers: CustomerProfileDto[];
  storeSettings: StoreSettingsDto;
  cachedAt: string;
}

export type PendingSaleStatus = "PENDING" | "SYNCING" | "SYNCED" | "ERROR";

export interface PendingOfflineSale {
  clientTxId: string;
  offlineCode: string;
  createdAt: string;
  operatorName: string | null;
  payload: Record<string, unknown>;
  previewOrder: OrderDto;
  status: PendingSaleStatus;
  attempts: number;
  lastError: string | null;
  syncedOrderCode: string | null;
  syncedAt: string | null;
}
