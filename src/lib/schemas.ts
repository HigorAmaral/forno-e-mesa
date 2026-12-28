import { z } from "zod";
import { isSafeProductImageUrl } from "./domain/validation.ts";

export const ImageUrlSchema = z
  .string()
  .max(450_000)
  .refine(isSafeProductImageUrl, "URL ou formato de imagem inválido.")
  .nullable()
  .optional();

export const PaymentMethodBaseEnum = z.enum([
  "DINHEIRO",
  "PIX",
  "CREDITO",
  "DEBITO",
  "VALE_REFEICAO",
]);

export const PaymentMethodEnum = z.enum([
  "DINHEIRO",
  "PIX",
  "CREDITO",
  "DEBITO",
  "VALE_REFEICAO",
  "MISTO",
]);

export const SplitPaymentPartSchema = z.object({
  method: PaymentMethodBaseEnum,
  amount: z.number().positive().max(500000),
});

export const OrderItemInputSchema = z.object({
  productId: z.number().int().positive(),
  qty: z.number().positive().max(1000),
  notes: z.string().max(240).optional(),
  selectedOptionIds: z.array(z.number().int().positive()).max(50).optional(),
});

export const CreateOrderSchema = z.object({
  channel: z.enum(["PDV_BALCAO", "MESA", "QR_MESA", "DELIVERY", "RETIRADA", "ENCOMENDA"]),
  tableNumber: z.number().int().positive().optional(),
  qrToken: z.string().min(4).max(128).optional(),
  customerId: z.number().int().positive().optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(40).optional(),
  redeemLoyaltyPoints: z.boolean().optional(),
  discount: z.number().min(0).max(50000).optional(),
  couponCode: z.string().max(32).optional(),
  applyServiceFee: z.boolean().optional(),
  notes: z.string().max(500).optional(),
  scheduledFor: z.string().max(40).optional(),
  payNow: z.boolean().optional(),
  paymentTiming: z.enum(["ONLINE", "ON_DELIVERY"]).optional(),
  paymentMethod: PaymentMethodEnum.optional(),
  splitPayments: z.array(SplitPaymentPartSchema).min(1).max(6).optional(),
  delivery: z
    .object({
      zoneId: z.number().int().positive().optional(),
      zipCode: z.string().max(16).optional(),
      address: z.string().max(200).optional(),
      number: z.string().max(30).optional(),
      complement: z.string().max(120).optional(),
      neighborhood: z.string().max(120).optional(),
      reference: z.string().max(240).optional(),
      changeFor: z.number().min(0).max(10000).optional(),
    })
    .optional(),
  items: z.array(OrderItemInputSchema).min(1).max(80),
  clientTxId: z
    .string()
    .trim()
    .min(8)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  offlineCode: z.string().trim().max(32).optional(),
  offlineCreatedAt: z.string().trim().max(40).optional(),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export const CheckoutOrderSchema = z.object({
  paymentMethod: PaymentMethodEnum,
  splitPayments: z.array(SplitPaymentPartSchema).min(1).max(6).optional(),
  discount: z.number().min(0).max(50000).optional(),
  applyServiceFee: z.boolean().optional(),
});

export const UpdateOrderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ACCEPT") }),
  z.object({
    action: z.literal("REJECT"),
    reason: z.string().min(2).max(240),
  }),
  z.object({
    action: z.literal("CANCEL"),
    reason: z.string().min(2).max(240).optional(),
  }),
  z.object({
    action: z.literal("TRANSFER_TABLE"),
    targetTableNumber: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("DELIVERY_STATUS"),
    deliveryStatus: z
      .enum([
        "AGUARDANDO_CONFIRMACAO",
        "CONFIRMADO",
        "EM_PREPARO",
        "PRONTO",
        "SAIU_ENTREGA",
        "ENTREGUE",
        "CANCELADO",
      ])
      .optional(),
    advance: z.boolean().optional(),
    courierId: z.number().int().positive().nullable().optional(),
    courierName: z.string().max(100).optional(),
  }),
]);

export const UpdateOrderItemStatusSchema = z.object({
  itemStatus: z.enum(["PENDENTE", "PREPARANDO", "PRONTO", "ENTREGUE", "CANCELADO"]),
});

export const CategorySchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(240).nullable().optional(),
  sector: z.enum(["PADARIA", "CONFEITARIA", "RESTAURANTE", "BEBIDAS", "COMBOS"]),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export const ProductSchema = z.object({
  sku: z.string().min(2).max(32).optional(),
  name: z.string().min(2).max(120),
  description: z.string().min(2).max(400),
  imageUrl: ImageUrlSchema,
  price: z.number().positive().max(50000),
  compareAtPrice: z.number().positive().max(50000).nullable().optional(),
  unit: z.enum(["UN", "KG", "FATIA", "PORCAO", "COMBO"]),
  prepStation: z.enum(["BALCAO", "FORNO", "CONFEITARIA", "COZINHA", "BAR"]),
  prepTimeMinutes: z.number().int().min(1).max(180).default(8),
  tags: z.array(z.string().max(32)).max(10).optional(),
  categoryId: z.number().int().positive(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  showInDelivery: z.boolean().optional(),
  showInMenu: z.boolean().optional(),
  trackStock: z.boolean().optional(),
  stockQty: z.number().min(0).max(100000).default(20),
  minStockQty: z.number().min(0).max(10000).default(5),
});

export const UpdateProductSchema = ProductSchema.partial();

export const ModifierGroupInputSchema = z.object({
  productId: z.number().int().positive(),
  groups: z
    .array(
      z.object({
        name: z.string().min(2).max(80),
        description: z.string().max(180).nullable().optional(),
        required: z.boolean().default(false),
        minSelect: z.number().int().min(0).max(20).default(0),
        maxSelect: z.number().int().min(1).max(20).default(1),
        sortOrder: z.number().int().min(0).max(100).default(0),
        options: z
          .array(
            z.object({
              name: z.string().min(1).max(80),
              priceDelta: z.number().min(0).max(5000).default(0),
              isAvailable: z.boolean().default(true),
              sortOrder: z.number().int().min(0).max(100).default(0),
            }),
          )
          .min(1)
          .max(40),
      }),
    )
    .max(20),
});

export const RecipeInputSchema = z.object({
  productId: z.number().int().positive(),
  items: z
    .array(
      z.object({
        ingredientId: z.number().int().positive(),
        qtyRequired: z.number().positive().max(1000),
      }),
    )
    .max(40),
});

export const IngredientSchema = z.object({
  name: z.string().min(2).max(120),
  unit: z.enum(["KG", "L", "UN", "G", "ML"]),
  currentQty: z.number().min(0).max(50000),
  minQty: z.number().min(0).max(10000),
  costPerUnit: z.number().min(0).max(50000),
  supplierName: z.string().max(120).nullable().optional(),
});

export const StockMovementInputSchema = z.object({
  ingredientId: z.number().int().positive().optional(),
  productId: z.number().int().positive().optional(),
  type: z.enum(["ENTRADA", "PERDA", "AJUSTE"]),
  qtyDelta: z.number().min(-50000).max(50000),
  unitCost: z.number().min(0).max(50000).optional(),
  reason: z.string().min(2).max(240),
});

export const DeliveryZoneSchema = z.object({
  name: z.string().min(2).max(80),
  fee: z.number().min(0).max(500),
  courierPayout: z.number().min(0).max(500).default(5),
  etaMinutes: z.number().int().min(5).max(240),
  minOrder: z.number().min(0).max(5000),
  isActive: z.boolean().optional(),
});

export const CourierSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(8).max(40),
  vehicle: z.enum(["MOTO", "BIKE", "CARRO"]).default("MOTO"),
  plate: z.string().max(20).nullable().optional(),
  defaultFee: z.number().min(0).max(500).default(5),
  isActive: z.boolean().optional(),
});

export const TableSchema = z.object({
  number: z.number().int().positive().max(300),
  name: z.string().min(2).max(60),
  area: z.enum(["SALAO", "VARANDA", "BALCAO"]),
  capacity: z.number().int().min(1).max(30),
});

export const TableActionSchema = z.object({
  status: z.enum(["LIVRE", "OCUPADA", "RESERVADA", "CONTA"]).optional(),
  action: z
    .enum(["CALL_WAITER", "DISMISS_WAITER", "REQUEST_BILL", "DISMISS_BILL", "ROTATE_QR"])
    .optional(),
  qrToken: z.string().min(4).max(128).optional(),
});

export const ReservationSchema = z.object({
  tableId: z.number().int().positive().nullable().optional(),
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(8).max(40),
  partySize: z.number().int().min(1).max(40),
  reservedFor: z.string().min(5).max(40),
  notes: z.string().max(300).optional(),
});

export const UpdateReservationSchema = z.object({
  id: z.number().int().positive(),
  status: z
    .enum(["PENDENTE", "CONFIRMADA", "SENTADA", "CANCELADA", "CONCLUIDA", "NAO_COMPARECEU"])
    .optional(),
  tableId: z.number().int().positive().nullable().optional(),
});

export const BatchSchema = z.object({
  productId: z.number().int().positive(),
  plannedQty: z.number().positive().max(5000),
  bakeTime: z.string().min(3).max(20),
  notes: z.string().max(240).optional(),
});

export const UpdateBatchSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(["AGENDADA", "NO_FORNO", "PRONTA"]),
  producedQty: z.number().min(0).max(5000).optional(),
});

export const CakeOrderSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(8).max(40),
  title: z.string().min(3).max(160),
  weightKg: z.number().positive().max(100),
  flavor: z.string().min(2).max(120),
  filling: z.string().min(2).max(120),
  themeNotes: z.string().max(400).optional(),
  deliveryDate: z.string().min(8).max(30),
  deliverySlot: z.string().min(3).max(20).optional(),
  totalPrice: z.number().positive().max(100000),
  depositPaid: z.number().min(0).max(100000).optional(),
});

export const UpdateCakeOrderSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(["ORCAMENTO", "CONFIRMADA", "PRODUCAO", "PRONTA", "ENTREGUE", "CANCELADA"]),
  depositPaid: z.number().min(0).max(100000).optional(),
});

export const CashActionSchema = z.object({
  action: z.enum(["OPEN", "CLOSE", "MOVEMENT"]),
  openingAmount: z.number().min(0).max(100000).optional(),
  closingAmount: z.number().min(0).max(500000).optional(),
  notes: z.string().max(300).optional(),
  movementType: z.enum(["SANGRIA", "SUPRIMENTO"]).optional(),
  amount: z.number().positive().max(100000).optional(),
  description: z.string().max(240).optional(),
});

export const FinancialEntrySchema = z.object({
  type: z.enum(["RECEITA", "DESPESA"]),
  category: z.enum([
    "FORNECEDOR",
    "ALUGUEL",
    "FOLHA",
    "ENERGIA",
    "IMPOSTOS",
    "VENDAS_EXTRA",
    "ENTREGADORES",
    "OUTROS",
  ]),
  description: z.string().min(2).max(200),
  counterparty: z.string().max(120).optional(),
  amount: z.number().positive().max(1000000),
  dueDate: z.string().min(8).max(20),
  status: z.enum(["PENDENTE", "PAGO", "ATRASADO"]).default("PENDENTE"),
  paymentMethod: z
    .enum(["PIX", "BOLETO", "TRANSFERENCIA", "DINHEIRO", "CREDITO", "DEBITO"])
    .optional(),
  notes: z.string().max(300).optional(),
});

export const UpdateFinancialEntrySchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(["PENDENTE", "PAGO", "ATRASADO"]),
  paymentMethod: z
    .enum(["PIX", "BOLETO", "TRANSFERENCIA", "DINHEIRO", "CREDITO", "DEBITO"])
    .optional(),
});

export const CouponSchema = z.object({
  code: z.string().min(3).max(32),
  label: z.string().min(2).max(120),
  type: z.enum(["PERCENT", "FIXED", "FREE_DELIVERY"]),
  value: z.number().min(0).max(50000),
  maxDiscount: z.number().min(0).max(50000).nullable().optional(),
  minOrder: z.number().min(0).max(50000).default(0),
  applicableChannel: z.enum(["ALL", "DELIVERY", "RETIRADA"]).default("ALL"),
  firstOrderOnly: z.boolean().default(false),
  maxUses: z.number().int().positive().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const UpdateCouponSchema = CouponSchema.partial().extend({
  id: z.number().int().positive(),
});

export const CustomerCreateSchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().min(8).max(40),
  email: z.string().email().max(120).optional().or(z.literal("")),
  favoriteItem: z.string().max(120).optional(),
  notes: z.string().max(300).optional(),
});

export const CustomerAddressSchema = z.object({
  label: z.string().min(2).max(40).default("Casa"),
  zipCode: z.string().max(16).optional(),
  street: z.string().min(3).max(160),
  number: z.string().min(1).max(30),
  complement: z.string().max(120).optional(),
  neighborhood: z.string().min(2).max(120),
  reference: z.string().max(240).optional(),
  zoneId: z.number().int().positive().nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const ReviewCreateSchema = z.object({
  code: z.string().min(3).max(32),
  token: z.string().min(4).max(128),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(400).optional(),
});

export const ReviewReplySchema = z.object({
  id: z.number().int().positive(),
  replyText: z.string().min(2).max(400),
});

export const ShiftNoteSchema = z.object({
  author: z.string().min(2).max(60),
  content: z.string().min(2).max(280),
  priority: z.enum(["NORMAL", "IMPORTANTE"]).default("NORMAL"),
});

export const StoreSettingsUpdateSchema = z.object({
  storeName: z.string().min(2).max(120).optional(),
  slogan: z.string().min(2).max(180).optional(),
  cnpj: z.string().max(24).nullable().optional(),
  phone: z.string().min(6).max(40).optional(),
  whatsapp: z.string().min(8).max(30).optional(),
  email: z.string().email().max(120).optional(),
  address: z.string().min(4).max(200).optional(),
  city: z.string().min(2).max(80).optional(),
  state: z.string().min(2).max(4).optional(),
  zipCode: z.string().min(5).max(16).optional(),
  logoUrl: ImageUrlSchema,
  bannerUrl: z.string().max(450_000).refine(isSafeProductImageUrl, "URL inválida").optional(),
  pixKey: z.string().min(3).max(120).optional(),
  pixKeyType: z.enum(["CPF", "CNPJ", "EMAIL", "PHONE", "RANDOM"]).optional(),
  pixMerchantName: z.string().min(2).max(40).optional(),
  pixMerchantCity: z.string().min(2).max(30).optional(),
  openingHoursText: z.string().min(2).max(120).optional(),
  businessHoursJson: z.string().max(2000).optional(),
  isDeliveryOpen: z.boolean().optional(),
  isPickupOpen: z.boolean().optional(),
  closedMessage: z.string().max(240).nullable().optional(),
  autoAcceptOrders: z.boolean().optional(),
  defaultPrepMinutes: z.number().int().min(5).max(120).optional(),
  dailyGoal: z.number().min(100).max(1000000).optional(),
  defaultServiceFeePct: z.number().min(0).max(30).optional(),
  freeDeliveryAbove: z.number().min(0).max(5000).optional(),
  creditCardFeePct: z.number().min(0).max(15).optional(),
  debitCardFeePct: z.number().min(0).max(15).optional(),
  loyaltyPointsPerReal: z.number().min(0).max(10).optional(),
  loyaltyRedeemPoints: z.number().int().min(1).max(1000).optional(),
  loyaltyRedeemValue: z.number().min(1).max(500).optional(),
  enforceSchedule: z.boolean().optional(),
  autoPrintOrders: z.boolean().optional(),
  printBridgeUrl: z.string().max(200).nullable().optional(),
  notifyEmail: z.boolean().optional(),
  notifyWhatsapp: z.boolean().optional(),
  promoBannerActive: z.boolean().optional(),
  promoBannerText: z.string().max(160).nullable().optional(),
  fiscalProvider: z.enum(["NENHUM", "FOCUS_NFE", "NUVEM_FISCAL"]).optional(),
  fiscalEnvironment: z.enum(["HOMOLOGACAO", "PRODUCAO"]).optional(),
});

export const StaffUserCreateSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(120),
  role: z.enum(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]),
  password: z.string().min(4).max(80),
  pin: z.string().min(4).max(16).optional(),
});

export const StaffUserUpdateSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(2).max(100).optional(),
  role: z.enum(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(4).max(80).optional(),
  pin: z.string().min(4).max(16).optional(),
});
