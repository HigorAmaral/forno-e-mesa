import { prisma } from "./prisma.ts";
import { hashSecret, generateOpaqueToken } from "../auth/crypto.ts";
import { DEFAULT_WEEKLY_SCHEDULE } from "../../lib/domain/schedule.ts";
import { buildPixBrCode } from "../../lib/domain/pix.ts";
import { normalizePhone } from "../../lib/domain/validation.ts";

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  const catCount = await prisma.category.count();
  if (catCount > 0) return;

  if (!seedPromise) {
    seedPromise = runSeed().finally(() => {
      seedPromise = null;
    });
  }
  await seedPromise;
}

export async function runSeed(): Promise<void> {
  const masterPin = process.env.ERP_OPERATOR_PIN?.trim() || "2026";

  // 1. Store settings singleton
  await prisma.storeSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: "Forno & Mesa",
      slogan: "Padaria Artesanal, Cafeteria & Bistrô",
      cnpj: "42.318.905/0001-74",
      phone: "(11) 99999-0000",
      whatsapp: "5511999990000",
      email: "contato@fornoemesa.com.br",
      address: "Rua das Flores, 240 — Centro",
      city: "São Paulo",
      state: "SP",
      zipCode: "01001-000",
      logoUrl: "/images/brand/logo-forno-e-mesa.png",
      bannerUrl: "/images/hero/forno-mesa-hero.jpg",
      pixKey: "contato@fornoemesa.com.br",
      pixKeyType: "EMAIL",
      pixMerchantName: "FORNO E MESA LTDA",
      pixMerchantCity: "SAO PAULO",
      openingHoursText: "Ter–Dom · 07:00 às 22:00",
      businessHoursJson: JSON.stringify(DEFAULT_WEEKLY_SCHEDULE),
      isDeliveryOpen: true,
      isPickupOpen: true,
      autoAcceptOrders: false,
      defaultPrepMinutes: 18,
      dailyGoal: 3200,
      defaultServiceFeePct: 10,
      freeDeliveryAbove: 150,
      creditCardFeePct: 3.2,
      debitCardFeePct: 1.6,
      loyaltyPointsPerReal: 0.1,
      loyaltyRedeemPoints: 10,
      loyaltyRedeemValue: 15,
    },
  });

  // 2. Staff users (RBAC)
  const staffCount = await prisma.staffUser.count();
  if (staffCount === 0) {
    await prisma.staffUser.createMany({
      data: [
        {
          name: "Higor Amaral",
          email: "admin@fornoemesa.com",
          role: "ADMIN",
          passwordHash: hashSecret("forno2026"),
          pinHash: hashSecret(masterPin),
          isActive: true,
        },
        {
          name: "Carla Mendes",
          email: "caixa@fornoemesa.com",
          role: "CAIXA",
          passwordHash: hashSecret("caixa2026"),
          pinHash: hashSecret("1010"),
          isActive: true,
        },
        {
          name: "Rafael Costa",
          email: "garcom@fornoemesa.com",
          role: "GARCOM",
          passwordHash: hashSecret("garcom2026"),
          pinHash: hashSecret("2020"),
          isActive: true,
        },
        {
          name: "Chef Marina",
          email: "cozinha@fornoemesa.com",
          role: "COZINHA",
          passwordHash: hashSecret("cozinha2026"),
          pinHash: hashSecret("3030"),
          isActive: true,
        },
      ],
      skipDuplicates: true,
    });
  }

  // 3. Categories
  const catDefs = [
    { name: "Destaques & Combos", slug: "destaques-combos", description: "Combinações artesanais com desconto especial", sector: "COMBOS", sortOrder: 1 },
    { name: "Padaria & Forno", slug: "padaria-forno", description: "Pães de fermentação natural e folhados", sector: "PADARIA", sortOrder: 2 },
    { name: "Confeitaria & Doces", slug: "confeitaria-doces", description: "Bolos, tortas e clássicos franceses", sector: "CONFEITARIA", sortOrder: 3 },
    { name: "Restaurante & Bistrô", slug: "restaurante-bistro", description: "Brunch, sanduíches artesanais e pratos quentes", sector: "RESTAURANTE", sortOrder: 4 },
    { name: "Cafés & Bebidas", slug: "cafes-bebidas", description: "Grãos especiais da Mantiqueira e sucos naturais", sector: "BEBIDAS", sortOrder: 5 },
  ];

  const categories = new Map<string, number>();
  for (const c of catDefs) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    });
    categories.set(c.slug, row.id);
  }

  // 4. Products (all 14 match real photos in public/images/products/*.jpg)
  const productDefs = [
    {
      sku: "CMB-001",
      slug: "combo-cafe-da-manha",
      name: "Combo Café da Manhã da Casa",
      description: "1 Cappuccino Italiano Especial, 1 Croissant de Manteiga folhado e 1 porção de Pão de Queijo Canastra (6 un) quentinho.",
      imageUrl: "/images/products/combo-cafe.jpg",
      price: 39.9,
      compareAtPrice: 47.5,
      unit: "COMBO",
      prepStation: "BAR",
      prepTimeMinutes: 8,
      tags: ["Mais vendido", "Promoção"],
      isFeatured: true,
      stockQty: 25,
      minStockQty: 5,
      categorySlug: "destaques-combos",
    },
    {
      sku: "PAD-001",
      slug: "pao-frances-crocante-kg",
      name: "Pão Francês Crocante (kg)",
      description: "Fermentação natural leve, casca fina dourada e miolo aerado assado a cada hora.",
      imageUrl: "/images/products/pao-frances.jpg",
      price: 22.9,
      compareAtPrice: null,
      unit: "KG",
      prepStation: "FORNO",
      prepTimeMinutes: 4,
      tags: ["Mais vendido", "Vegetariano"],
      isFeatured: true,
      stockQty: 22,
      minStockQty: 6,
      categorySlug: "padaria-forno",
    },
    {
      sku: "PAD-002",
      slug: "croissant-de-manteiga",
      name: "Croissant de Manteiga",
      description: "Massa folhada francesa com 27 camadas laminadas à mão e manteiga extra sem sal.",
      imageUrl: "/images/products/croissant.jpg",
      price: 14.5,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "FORNO",
      prepTimeMinutes: 4,
      tags: ["Mais vendido", "Vegetariano"],
      isFeatured: true,
      stockQty: 32,
      minStockQty: 8,
      categorySlug: "padaria-forno",
    },
    {
      sku: "PAD-003",
      slug: "pao-de-queijo-canastra",
      name: "Pão de Queijo Canastra (6 un)",
      description: "Receita mineira artesanal com queijo Canastra curado e polvilho fresco da roça.",
      imageUrl: "/images/products/pao-queijo.jpg",
      price: 18.0,
      compareAtPrice: null,
      unit: "PORCAO",
      prepStation: "FORNO",
      prepTimeMinutes: 6,
      tags: ["Sem glúten", "Vegetariano"],
      isFeatured: false,
      stockQty: 28,
      minStockQty: 6,
      categorySlug: "padaria-forno",
    },
    {
      sku: "PAD-004",
      slug: "baguete-rustica-levain",
      name: "Baguete Rústica Levain",
      description: "36h de fermentação lenta a frio, crosta caramelizada e alvéolos abertos.",
      imageUrl: "/images/products/baguete-levain.jpg",
      price: 19.5,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "FORNO",
      prepTimeMinutes: 4,
      tags: ["Vegetariano", "Vegano"],
      isFeatured: false,
      stockQty: 14,
      minStockQty: 4,
      categorySlug: "padaria-forno",
    },
    {
      sku: "CNF-001",
      slug: "fatia-bolo-red-velvet",
      name: "Fatia Bolo Red Velvet",
      description: "Massa aveludada de cacau com camadas generosas de frosting de cream cheese e frutas vermelhas.",
      imageUrl: "/images/products/red-velvet.jpg",
      price: 24.0,
      compareAtPrice: 28.0,
      unit: "FATIA",
      prepStation: "CONFEITARIA",
      prepTimeMinutes: 4,
      tags: ["Mais vendido", "Promoção", "Vegetariano"],
      isFeatured: true,
      stockQty: 16,
      minStockQty: 4,
      categorySlug: "confeitaria-doces",
    },
    {
      sku: "CNF-002",
      slug: "tartelete-limao-siciliano",
      name: "Tartelete de Limão Siciliano",
      description: "Massa sablée amanteigada, curd cítrico fresco e merengue suíço maçaricado.",
      imageUrl: "/images/products/tartelete-limao.jpg",
      price: 19.0,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "CONFEITARIA",
      prepTimeMinutes: 4,
      tags: ["Vegetariano"],
      isFeatured: false,
      stockQty: 18,
      minStockQty: 5,
      categorySlug: "confeitaria-doces",
    },
    {
      sku: "CNF-003",
      slug: "mil-folhas-de-baunilha",
      name: "Mil-Folhas de Baunilha",
      description: "Folhado caramelizado montado na hora com creme pâtissière de fava de baunilha.",
      imageUrl: "/images/products/mil-folhas.jpg",
      price: 26.5,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "CONFEITARIA",
      prepTimeMinutes: 7,
      tags: ["Vegetariano"],
      isFeatured: false,
      stockQty: 10,
      minStockQty: 3,
      categorySlug: "confeitaria-doces",
    },
    {
      sku: "RST-001",
      slug: "risoto-funghi-escalope",
      name: "Risoto de Funghi com Escalope",
      description: "Arroz arbório italiano ao vinho branco, cogumelos salteados e escalope de filé mignon.",
      imageUrl: "/images/products/risoto-funghi.jpg",
      price: 68.0,
      compareAtPrice: 76.0,
      unit: "PORCAO",
      prepStation: "COZINHA",
      prepTimeMinutes: 18,
      tags: ["Mais vendido", "Sem glúten"],
      isFeatured: true,
      stockQty: 22,
      minStockQty: 4,
      categorySlug: "restaurante-bistro",
    },
    {
      sku: "RST-002",
      slug: "brunch-da-casa",
      name: "Brunch da Casa (Para 1)",
      description: "Ovos beneditinos no brioche tostado, hollandaise, bacon artesanal, frutas vermelhas e mini croissant.",
      imageUrl: "/images/products/brunch-casa.jpg",
      price: 54.0,
      compareAtPrice: null,
      unit: "PORCAO",
      prepStation: "COZINHA",
      prepTimeMinutes: 14,
      tags: ["Mais vendido"],
      isFeatured: true,
      stockQty: 18,
      minStockQty: 4,
      categorySlug: "restaurante-bistro",
    },
    {
      sku: "RST-003",
      slug: "file-parmegiana-artesanal",
      name: "Filé à Parmegiana Artesanal",
      description: "Filé mignon empanado em panko, molho pomodoro rústico, muçarela de búfala e purê cremoso.",
      imageUrl: "/images/products/parmegiana.jpg",
      price: 72.0,
      compareAtPrice: null,
      unit: "PORCAO",
      prepStation: "COZINHA",
      prepTimeMinutes: 20,
      tags: ["Mais vendido"],
      isFeatured: false,
      stockQty: 15,
      minStockQty: 4,
      categorySlug: "restaurante-bistro",
    },
    {
      sku: "RST-004",
      slug: "croissant-tostado-parma-brie",
      name: "Croissant Tostado Parma & Brie",
      description: "Presunto cru italiano, queijo brie derretido, rúcula selvagem e redução de balsâmico.",
      imageUrl: "/images/products/croissant-parma.jpg",
      price: 38.0,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "COZINHA",
      prepTimeMinutes: 9,
      tags: ["Mais vendido"],
      isFeatured: false,
      stockQty: 16,
      minStockQty: 4,
      categorySlug: "restaurante-bistro",
    },
    {
      sku: "BEB-001",
      slug: "cappuccino-italiano-especial",
      name: "Cappuccino Italiano Especial",
      description: "Duplo espresso de grãos da Serra da Mantiqueira, leite cremoso vaporizado e cacau belga.",
      imageUrl: "/images/products/cappuccino.jpg",
      price: 15.0,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "BAR",
      prepTimeMinutes: 4,
      tags: ["Mais vendido", "Sem glúten", "Vegetariano"],
      isFeatured: true,
      stockQty: 75,
      minStockQty: 12,
      categorySlug: "cafes-bebidas",
    },
    {
      sku: "BEB-002",
      slug: "suco-natural-laranja",
      name: "Suco Natural de Laranja 400ml",
      description: "Espremido na hora com laranjas selecionadas, gelado e sem adição de açúcar.",
      imageUrl: "/images/products/suco-laranja.jpg",
      price: 14.0,
      compareAtPrice: null,
      unit: "UN",
      prepStation: "BAR",
      prepTimeMinutes: 3,
      tags: ["Vegano", "Sem glúten", "Vegetariano"],
      isFeatured: false,
      stockQty: 40,
      minStockQty: 8,
      categorySlug: "cafes-bebidas",
    },
  ];

  const productIds = new Map<string, number>();
  for (const p of productDefs) {
    const categoryId = categories.get(p.categorySlug)!;
    const row = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: {
        sku: p.sku,
        slug: p.slug,
        name: p.name,
        description: p.description,
        imageUrl: p.imageUrl,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        unit: p.unit,
        prepStation: p.prepStation,
        prepTimeMinutes: p.prepTimeMinutes,
        tags: p.tags,
        isAvailable: true,
        isFeatured: p.isFeatured,
        showInDelivery: true,
        showInMenu: true,
        trackStock: true,
        stockQty: p.stockQty,
        minStockQty: p.minStockQty,
        categoryId,
      },
    });
    productIds.set(p.sku, row.id);
  }

  // 5. Modifier Groups (Complementos & Adicionais)
  const existingMods = await prisma.modifierGroup.count();
  if (existingMods === 0) {
    const addMods = async (
      sku: string,
      groups: Array<{
        name: string;
        description?: string;
        required: boolean;
        minSelect: number;
        maxSelect: number;
        options: Array<{ name: string; priceDelta: number }>;
      }>,
    ) => {
      const productId = productIds.get(sku);
      if (!productId) return;
      for (let gi = 0; gi < groups.length; gi += 1) {
        const g = groups[gi];
        await prisma.modifierGroup.create({
          data: {
            productId,
            name: g.name,
            description: g.description ?? null,
            required: g.required,
            minSelect: g.minSelect,
            maxSelect: g.maxSelect,
            sortOrder: gi,
            options: {
              create: g.options.map((o, oi) => ({
                name: o.name,
                priceDelta: o.priceDelta,
                isAvailable: true,
                sortOrder: oi,
              })),
            },
          },
        });
      }
    };

    await addMods("BEB-001", [
      {
        name: "Escolha o leite",
        required: true,
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: "Leite Integral Fresco", priceDelta: 0 },
          { name: "Leite Zero Lactose", priceDelta: 2.0 },
          { name: "Leite de Aveia Artesanal", priceDelta: 4.5 },
        ],
      },
      {
        name: "Adicionais da Cafeteria",
        description: "Escolha até 3 extras",
        required: false,
        minSelect: 0,
        maxSelect: 3,
        options: [
          { name: "Shot Extra de Espresso", priceDelta: 5.0 },
          { name: "Calda de Caramelo Salgado", priceDelta: 3.5 },
          { name: "Chantilly Fresco", priceDelta: 4.0 },
        ],
      },
    ]);

    await addMods("CMB-001", [
      {
        name: "Bebida do Combo",
        required: true,
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: "Cappuccino Italiano Especial", priceDelta: 0 },
          { name: "Cappuccino com Leite de Aveia", priceDelta: 4.5 },
          { name: "Suco Natural de Laranja 400ml", priceDelta: 0 },
        ],
      },
      {
        name: "Acompanhamento Extra",
        required: false,
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: "Manteiga de Garrafa & Geleia", priceDelta: 5.0 },
          { name: "Fatia de Queijo Minas Curado", priceDelta: 6.5 },
        ],
      },
    ]);

    await addMods("RST-001", [
      {
        name: "Ponto do Escalope",
        required: true,
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: "Ao Ponto (Recomendado)", priceDelta: 0 },
          { name: "Mal Passado", priceDelta: 0 },
          { name: "Bem Passado", priceDelta: 0 },
        ],
      },
      {
        name: "Extras do Bistrô",
        required: false,
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: "Azeite Trufado", priceDelta: 7.0 },
          { name: "Lascas de Parmesão Extra", priceDelta: 6.0 },
        ],
      },
    ]);

    await addMods("RST-002", [
      {
        name: "Ponto dos Ovos Beneditinos",
        required: true,
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: "Gema Cremosa (Clássico)", priceDelta: 0 },
          { name: "Gema Bem Cozida", priceDelta: 0 },
        ],
      },
      {
        name: "Turbine seu Brunch",
        required: false,
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: "Abacate Temperado", priceDelta: 8.0 },
          { name: "Porção Extra de Bacon", priceDelta: 9.0 },
        ],
      },
    ]);

    await addMods("PAD-003", [
      {
        name: "Adicionar Recheio Quentinho",
        required: false,
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: "Requeijão de Corte", priceDelta: 5.5 },
          { name: "Goiabada Cascão", priceDelta: 4.5 },
        ],
      },
    ]);

    await addMods("RST-004", [
      {
        name: "Extras do Sanduíche",
        required: false,
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: "Mel Trufado", priceDelta: 6.0 },
          { name: "Dobro de Queijo Brie", priceDelta: 9.0 },
        ],
      },
    ]);
  }

  // 6. Ingredients & Recipes
  const ingredientDefs = [
    { name: "Farinha de Trigo Tipo 1", unit: "KG", currentQty: 48, minQty: 15, costPerUnit: 5.4, supplierName: "Moinho Ouro" },
    { name: "Manteiga Extra Sem Sal", unit: "KG", currentQty: 6.2, minQty: 8, costPerUnit: 46.0, supplierName: "Laticínios Serra" },
    { name: "Chocolate Belga 70%", unit: "KG", currentQty: 4.1, minQty: 5, costPerUnit: 89.0, supplierName: "Cacau Import" },
    { name: "Creme de Leite Fresco", unit: "L", currentQty: 11, minQty: 4, costPerUnit: 29.0, supplierName: "Laticínios Serra" },
    { name: "Filé Mignon Limpo", unit: "KG", currentQty: 12.5, minQty: 5, costPerUnit: 78.0, supplierName: "Frigorífico Prime" },
    { name: "Arroz Arbório Italiano", unit: "KG", currentQty: 9.0, minQty: 3, costPerUnit: 24.5, supplierName: "Empório Itália" },
    { name: "Café Especial em Grãos", unit: "KG", currentQty: 7.5, minQty: 3, costPerUnit: 64.0, supplierName: "Torrefação Mantiqueira" },
    { name: "Queijo Canastra Curado", unit: "KG", currentQty: 3.1, minQty: 4, costPerUnit: 68.0, supplierName: "Fazenda Minas" },
  ];

  const ingIds = new Map<string, number>();
  for (const ing of ingredientDefs) {
    const row = await prisma.ingredient.upsert({
      where: { name: ing.name },
      update: {},
      create: ing,
    });
    ingIds.set(ing.name, row.id);
  }

  const recipeDefs = [
    { sku: "PAD-001", ing: "Farinha de Trigo Tipo 1", qty: 0.72 },
    { sku: "PAD-002", ing: "Farinha de Trigo Tipo 1", qty: 0.08 },
    { sku: "PAD-002", ing: "Manteiga Extra Sem Sal", qty: 0.05 },
    { sku: "PAD-003", ing: "Queijo Canastra Curado", qty: 0.09 },
    { sku: "PAD-004", ing: "Farinha de Trigo Tipo 1", qty: 0.28 },
    { sku: "CNF-001", ing: "Chocolate Belga 70%", qty: 0.03 },
    { sku: "CNF-001", ing: "Creme de Leite Fresco", qty: 0.04 },
    { sku: "CNF-003", ing: "Creme de Leite Fresco", qty: 0.08 },
    { sku: "CNF-003", ing: "Manteiga Extra Sem Sal", qty: 0.03 },
    { sku: "RST-001", ing: "Arroz Arbório Italiano", qty: 0.14 },
    { sku: "RST-001", ing: "Filé Mignon Limpo", qty: 0.18 },
    { sku: "RST-002", ing: "Manteiga Extra Sem Sal", qty: 0.03 },
    { sku: "RST-003", ing: "Filé Mignon Limpo", qty: 0.22 },
    { sku: "BEB-001", ing: "Café Especial em Grãos", qty: 0.02 },
    { sku: "CMB-001", ing: "Café Especial em Grãos", qty: 0.02 },
    { sku: "CMB-001", ing: "Queijo Canastra Curado", qty: 0.09 },
    { sku: "CMB-001", ing: "Manteiga Extra Sem Sal", qty: 0.05 },
  ];

  for (const r of recipeDefs) {
    const productId = productIds.get(r.sku);
    const ingredientId = ingIds.get(r.ing);
    if (!productId || !ingredientId) continue;
    await prisma.recipeItem.upsert({
      where: { productId_ingredientId: { productId, ingredientId } },
      update: {},
      create: { productId, ingredientId, qtyRequired: r.qty },
    });
  }

  // 7. Delivery Zones
  const zoneDefs = [
    { name: "Centro", fee: 5, courierPayout: 4.5, etaMinutes: 25, minOrder: 20 },
    { name: "Jardim América", fee: 7, courierPayout: 6.0, etaMinutes: 32, minOrder: 25 },
    { name: "Vila Nova", fee: 8.5, courierPayout: 7.0, etaMinutes: 38, minOrder: 30 },
    { name: "Bela Vista", fee: 10, courierPayout: 8.5, etaMinutes: 42, minOrder: 35 },
    { name: "Chácaras & Condomínios", fee: 16, courierPayout: 13.0, etaMinutes: 55, minOrder: 55 },
  ];
  const zoneIds = new Map<string, number>();
  for (const z of zoneDefs) {
    const row = await prisma.deliveryZone.upsert({
      where: { name: z.name },
      update: {},
      create: z,
    });
    zoneIds.set(z.name, row.id);
  }

  // 8. Couriers
  if ((await prisma.courier.count()) === 0) {
    await prisma.courier.createMany({
      data: [
        { name: "Lucas Motoboy", phone: "(11) 98111-2233", vehicle: "MOTO", plate: "FME-2026", defaultFee: 6.0, isActive: true },
        { name: "Mateus Bike", phone: "(11) 98222-3344", vehicle: "BIKE", plate: null, defaultFee: 4.5, isActive: true },
        { name: "Rodrigo Express", phone: "(11) 98333-4455", vehicle: "MOTO", plate: "BRA-9D41", defaultFee: 7.0, isActive: true },
      ],
    });
  }
  const couriers = await prisma.courier.findMany({ orderBy: { id: "asc" } });

  // 9. Dining Tables (10 tables across SALAO, VARANDA, BALCAO)
  const tableDefs = [
    { number: 1, name: "Mesa 01", area: "SALAO", capacity: 4 },
    { number: 2, name: "Mesa 02", area: "SALAO", capacity: 4 },
    { number: 3, name: "Mesa 03", area: "SALAO", capacity: 2 },
    { number: 4, name: "Mesa 04", area: "SALAO", capacity: 6 },
    { number: 5, name: "Mesa 05", area: "VARANDA", capacity: 4 },
    { number: 6, name: "Mesa 06", area: "VARANDA", capacity: 2 },
    { number: 7, name: "Mesa 07", area: "VARANDA", capacity: 6 },
    { number: 8, name: "Mesa 08", area: "SALAO", capacity: 4 },
    { number: 9, name: "Balcão 01", area: "BALCAO", capacity: 2 },
    { number: 10, name: "Balcão 02", area: "BALCAO", capacity: 2 },
  ];
  const tableIds = new Map<number, number>();
  for (const t of tableDefs) {
    const row = await prisma.diningTable.upsert({
      where: { number: t.number },
      update: {},
      create: {
        ...t,
        status: "LIVRE",
        qrToken: `mesa-${String(t.number).padStart(2, "0")}-${generateOpaqueToken(6)}`,
      },
    });
    tableIds.set(t.number, row.id);
  }

  // 10. Promo Coupons
  if ((await prisma.promoCoupon.count()) === 0) {
    await prisma.promoCoupon.createMany({
      data: [
        {
          code: "FORNO10",
          label: "10% OFF (até R$ 30)",
          type: "PERCENT",
          value: 10,
          maxDiscount: 30,
          minOrder: 0,
          applicableChannel: "ALL",
          firstOrderOnly: false,
          isActive: true,
        },
        {
          code: "BEMVINDO",
          label: "R$ 10 OFF no 1º pedido acima de R$ 40",
          type: "FIXED",
          value: 10,
          minOrder: 40,
          applicableChannel: "ALL",
          firstOrderOnly: true,
          isActive: true,
        },
        {
          code: "FRETEZERO",
          label: "Frete grátis no Delivery",
          type: "FREE_DELIVERY",
          value: 0,
          minOrder: 35,
          applicableChannel: "DELIVERY",
          firstOrderOnly: false,
          isActive: true,
        },
      ],
      skipDuplicates: true,
    });
  }

  // 11. Customers + Addresses
  if ((await prisma.customerProfile.count()) === 0) {
    const defaultPinHash = hashSecret("1234");
    const c1 = await prisma.customerProfile.create({
      data: {
        name: "Beatriz Vasconcelos",
        phone: "(11) 98812-3401",
        phoneNormalized: normalizePhone("(11) 98812-3401"),
        email: "beatriz.v@email.com",
        favoriteItem: "Cappuccino Italiano Especial",
        loyaltyPoints: 42,
        totalSpent: 540,
        visitsCount: 11,
        notes: "Prefere leite de aveia",
        pinHash: defaultPinHash,
        addresses: {
          create: {
            label: "Casa",
            zipCode: "01310-100",
            street: "Rua Augusta",
            number: "1420",
            complement: "Apto 42",
            neighborhood: "Centro",
            reference: "Próximo à praça",
            zoneId: zoneIds.get("Centro") ?? null,
            isDefault: true,
          },
        },
      },
    });
    await prisma.customerProfile.create({
      data: {
        name: "Eduardo Nogueira",
        phone: "(11) 97654-2210",
        phoneNormalized: normalizePhone("(11) 97654-2210"),
        email: "edu.nogueira@email.com",
        favoriteItem: "Risoto de Funghi com Escalope",
        loyaltyPoints: 18,
        totalSpent: 285.5,
        visitsCount: 5,
        notes: "Cliente habitual do almoço",
        pinHash: defaultPinHash,
        addresses: {
          create: {
            label: "Trabalho",
            zipCode: "01424-001",
            street: "Alameda das Acácias",
            number: "315",
            neighborhood: "Jardim América",
            zoneId: zoneIds.get("Jardim América") ?? null,
            isDefault: true,
          },
        },
      },
    });
    await prisma.customerProfile.create({
      data: {
        name: "Helena Guimarães",
        phone: "(11) 99321-8899",
        phoneNormalized: normalizePhone("(11) 99321-8899"),
        favoriteItem: "Fatia Bolo Red Velvet",
        loyaltyPoints: 9,
        totalSpent: 112,
        visitsCount: 3,
        pinHash: defaultPinHash,
      },
    });
    void c1;
  }

  // 12. Open Cash Session
  if ((await prisma.cashRegisterSession.count()) === 0) {
    await prisma.cashRegisterSession.create({
      data: {
        openedBy: "Carla Mendes",
        openingAmount: 250,
        expectedAmount: 250,
        status: "ABERTO",
        movements: {
          create: [
            {
              type: "VENDA",
              paymentMethod: "PIX",
              amount: 109.9,
              description: "Recebimento PED-0001 (PIX)",
              actorName: "Carla Mendes",
            },
            {
              type: "VENDA",
              paymentMethod: "CREDITO",
              amount: 147.0,
              description: "Recebimento PED-0002 (CREDITO)",
              actorName: "Carla Mendes",
            },
          ],
        },
      },
    });
  }

  // 13. Realistic demo orders (Paid, Active, Awaiting Confirm, Dispatched)
  if ((await prisma.order.count()) === 0) {
    const customers = await prisma.customerProfile.findMany({ orderBy: { id: "asc" } });
    const beatriz = customers[0];
    const eduardo = customers[1];
    const centroZoneId = zoneIds.get("Centro") ?? null;
    const jdZoneId = zoneIds.get("Jardim América") ?? null;
    const now = Date.now();

    // Paid delivery order with review
    const o1 = await prisma.order.create({
      data: {
        code: "PED-0001",
        channel: "DELIVERY",
        status: "ENTREGUE",
        paymentStatus: "PAGO",
        paymentMethod: "PIX",
        subtotal: 104.9,
        discount: 0,
        serviceFee: 0,
        deliveryFee: 5.0,
        total: 109.9,
        loyaltyPointsEarned: 10,
        customerId: beatriz?.id ?? null,
        customerName: beatriz?.name ?? "Beatriz Vasconcelos",
        customerPhone: beatriz?.phone ?? "(11) 98812-3401",
        customerPhoneNormalized: beatriz?.phoneNormalized ?? "11988123401",
        deliveryStatus: "ENTREGUE",
        deliveryZoneId: centroZoneId,
        courierId: couriers[1]?.id ?? null,
        courierName: couriers[1]?.name ?? "Mateus Bike",
        courierFee: 4.5,
        courierPaid: false,
        deliveryZipCode: "01310-100",
        deliveryAddress: "Rua Augusta",
        deliveryNumber: "1420",
        deliveryComplement: "Apto 42",
        deliveryNeighborhood: "Centro",
        estimatedMinutes: 30,
        trackingToken: generateOpaqueToken(9),
        confirmedAt: new Date(now - 95 * 60000),
        readyAt: new Date(now - 75 * 60000),
        dispatchedAt: new Date(now - 70 * 60000),
        deliveredAt: new Date(now - 52 * 60000),
        paidAt: new Date(now - 52 * 60000),
        createdAt: new Date(now - 100 * 60000),
        items: {
          create: [
            {
              productId: productIds.get("CMB-001"),
              productName: "Combo Café da Manhã da Casa",
              prepStation: "BAR",
              qty: 1,
              unitPrice: 39.9,
              modifiersTotal: 0,
              totalPrice: 39.9,
              itemStatus: "ENTREGUE",
            },
            {
              productId: productIds.get("RST-002"),
              productName: "Brunch da Casa (Para 1)",
              prepStation: "COZINHA",
              qty: 1,
              unitPrice: 54.0,
              modifiersTotal: 0,
              totalPrice: 54.0,
              itemStatus: "ENTREGUE",
            },
            {
              productId: productIds.get("BEB-001"),
              productName: "Cappuccino Italiano Especial",
              prepStation: "BAR",
              qty: 1,
              unitPrice: 11.0,
              modifiersTotal: 0,
              totalPrice: 11.0,
              itemStatus: "ENTREGUE",
            },
          ],
        },
        events: {
          create: [
            { status: "AGUARDANDO_CONFIRMACAO", label: "Pedido recebido", actorName: "Cliente", createdAt: new Date(now - 100 * 60000) },
            { status: "CONFIRMADO", label: "Pedido confirmado", actorName: "Carla Mendes", createdAt: new Date(now - 95 * 60000) },
            { status: "EM_PREPARO", label: "Em preparo na cozinha", actorName: "Chef Marina", createdAt: new Date(now - 90 * 60000) },
            { status: "SAIU_ENTREGA", label: "Saiu para entrega com Mateus Bike", actorName: "Carla Mendes", createdAt: new Date(now - 70 * 60000) },
            { status: "ENTREGUE", label: "Pedido entregue", actorName: "Mateus Bike", createdAt: new Date(now - 52 * 60000) },
          ],
        },
      },
    });

    await prisma.orderReview.create({
      data: {
        orderId: o1.id,
        rating: 5,
        customerName: "Beatriz Vasconcelos",
        comment: "O croissant chegou ainda quentinho e o cappuccino estava impecável!",
      },
    });

    // Paid dine-in order
    await prisma.order.create({
      data: {
        code: "PED-0002",
        channel: "MESA",
        status: "ENTREGUE",
        paymentStatus: "PAGO",
        paymentMethod: "CREDITO",
        subtotal: 140.0,
        discount: 0,
        serviceFee: 7.0,
        deliveryFee: 0,
        total: 147.0,
        tableId: tableIds.get(2) ?? null,
        customerId: eduardo?.id ?? null,
        customerName: eduardo?.name ?? "Eduardo Nogueira",
        operatorName: "Rafael Costa",
        paidAt: new Date(now - 40 * 60000),
        createdAt: new Date(now - 80 * 60000),
        items: {
          create: [
            {
              productId: productIds.get("RST-001"),
              productName: "Risoto de Funghi com Escalope",
              prepStation: "COZINHA",
              qty: 1,
              unitPrice: 68.0,
              modifiersTotal: 0,
              totalPrice: 68.0,
              itemStatus: "ENTREGUE",
            },
            {
              productId: productIds.get("RST-003"),
              productName: "Filé à Parmegiana Artesanal",
              prepStation: "COZINHA",
              qty: 1,
              unitPrice: 72.0,
              modifiersTotal: 0,
              totalPrice: 72.0,
              itemStatus: "ENTREGUE",
            },
          ],
        },
      },
    });

    // Occupied table 4 order
    await prisma.order.create({
      data: {
        code: "PED-0003",
        channel: "QR_MESA",
        status: "EM_PREPARO",
        paymentStatus: "PENDENTE",
        subtotal: 92.0,
        discount: 0,
        serviceFee: 9.2,
        deliveryFee: 0,
        total: 101.2,
        tableId: tableIds.get(4) ?? null,
        customerName: "Mesa 04 (QR)",
        createdAt: new Date(now - 12 * 60000),
        items: {
          create: [
            {
              productId: productIds.get("RST-004"),
              productName: "Croissant Tostado Parma & Brie",
              prepStation: "COZINHA",
              qty: 1,
              unitPrice: 38.0,
              modifiersTotal: 0,
              totalPrice: 38.0,
              itemStatus: "PREPARANDO",
            },
            {
              productId: productIds.get("RST-002"),
              productName: "Brunch da Casa (Para 1)",
              prepStation: "COZINHA",
              qty: 1,
              unitPrice: 54.0,
              modifiersTotal: 0,
              totalPrice: 54.0,
              itemStatus: "PENDENTE",
            },
          ],
        },
      },
    });
    await prisma.diningTable.update({
      where: { number: 4 },
      data: { status: "OCUPADA" },
    });

    // Awaiting confirmation Delivery order with real PIX payload
    const pixCode = buildPixBrCode({
      key: "contato@fornoemesa.com.br",
      merchantName: "FORNO E MESA LTDA",
      merchantCity: "SAO PAULO",
      amount: 70.9,
      txid: "PED0004",
      description: "Pedido PED-0004",
    });

    await prisma.order.create({
      data: {
        code: "PED-0004",
        channel: "DELIVERY",
        status: "AGUARDANDO_CONFIRMACAO",
        paymentStatus: "PENDENTE",
        paymentMethod: "PIX",
        pixPayload: pixCode,
        subtotal: 63.9,
        discount: 0,
        serviceFee: 0,
        deliveryFee: 7.0,
        total: 70.9,
        customerName: "Camila Ferreira",
        customerPhone: "(11) 99112-4455",
        customerPhoneNormalized: "11991124455",
        deliveryStatus: "AGUARDANDO_CONFIRMACAO",
        deliveryZoneId: jdZoneId,
        deliveryZipCode: "01424-001",
        deliveryAddress: "Alameda Lorena",
        deliveryNumber: "810",
        deliveryNeighborhood: "Jardim América",
        deliveryReference: "Portaria 2",
        estimatedMinutes: 40,
        trackingToken: generateOpaqueToken(9),
        createdAt: new Date(now - 3 * 60000),
        items: {
          create: [
            {
              productId: productIds.get("CMB-001"),
              productName: "Combo Café da Manhã da Casa",
              prepStation: "BAR",
              qty: 1,
              unitPrice: 39.9,
              modifiersTotal: 0,
              totalPrice: 39.9,
              itemStatus: "PENDENTE",
            },
            {
              productId: productIds.get("CNF-001"),
              productName: "Fatia Bolo Red Velvet",
              prepStation: "CONFEITARIA",
              qty: 1,
              unitPrice: 24.0,
              modifiersTotal: 0,
              totalPrice: 24.0,
              itemStatus: "PENDENTE",
            },
          ],
        },
        events: {
          create: [
            { status: "AGUARDANDO_CONFIRMACAO", label: "Pedido recebido — aguardando loja confirmar", actorName: "Cliente", createdAt: new Date(now - 3 * 60000) },
          ],
        },
      },
    });
  }

  // 14. Bakery Batches
  if ((await prisma.bakeryBatch.count()) === 0) {
    await prisma.bakeryBatch.createMany({
      data: [
        { productId: productIds.get("PAD-001")!, productName: "Pão Francês Crocante (kg)", plannedQty: 15, producedQty: 15, status: "PRONTA", bakeTime: "07:00", notes: "Fornada da abertura" },
        { productId: productIds.get("PAD-002")!, productName: "Croissant de Manteiga", plannedQty: 24, producedQty: 0, status: "NO_FORNO", bakeTime: "16:30", notes: "Saindo quentinho em 10 min" },
        { productId: productIds.get("PAD-004")!, productName: "Baguete Rústica Levain", plannedQty: 12, producedQty: 0, status: "AGENDADA", bakeTime: "18:00" },
      ],
    });
  }

  // 15. Cake custom orders
  if ((await prisma.cakeCustomOrder.count()) === 0) {
    const plus2 = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    await prisma.cakeCustomOrder.create({
      data: {
        code: "ENC-0001",
        customerName: "Mariana Oliveira",
        customerPhone: "(11) 98444-1122",
        customerPhoneNormalized: "11984441122",
        title: "Bolo Red Velvet Aniversário",
        weightKg: 2.5,
        flavor: "Red Velvet com cacau",
        filling: "Cream cheese e frutas vermelhas",
        themeNotes: "Acabamento minimalista com framboesas frescas",
        deliveryDate: plus2,
        deliverySlot: "17:00",
        totalPrice: 340.0,
        depositPaid: 170.0,
        status: "CONFIRMADA",
      },
    });
  }

  // 16. Table Reservations
  if ((await prisma.tableReservation.count()) === 0) {
    const today = new Date().toISOString().slice(0, 10);
    await prisma.tableReservation.createMany({
      data: [
        {
          code: "RES-0001",
          tableId: tableIds.get(7) ?? null,
          customerName: "Família Mendonça",
          customerPhone: "(11) 98211-4400",
          customerPhoneNormalized: "11982114400",
          partySize: 6,
          reservedFor: `${today} 19:30`,
          status: "CONFIRMADA",
          notes: "Aniversário — varanda",
        },
        {
          code: "RES-0002",
          tableId: tableIds.get(6) ?? null,
          customerName: "Juliana & Pedro",
          customerPhone: "(11) 97123-8821",
          customerPhoneNormalized: "11971238821",
          partySize: 2,
          reservedFor: `${today} 20:30`,
          status: "PENDENTE",
        },
      ],
    });
  }

  // 17. Shift Notes & Financial Entries
  if ((await prisma.shiftNote.count()) === 0) {
    await prisma.shiftNote.createMany({
      data: [
        { author: "Barista Lucas", content: "Ajustar moagem do grão Mantiqueira (extração ideal em 27s).", priority: "IMPORTANTE", isDone: false },
        { author: "Confeitaria", content: "Bolo Red Velvet ENC-0001 com sinal de 50% confirmado.", priority: "NORMAL", isDone: false },
        { author: "Gerência", content: "Conferir reposição de Manteiga Extra e Chocolate Belga 70%.", priority: "IMPORTANTE", isDone: false },
      ],
    });
  }

  if ((await prisma.financialEntry.count()) === 0) {
    const today = new Date().toISOString().slice(0, 10);
    const plus3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await prisma.financialEntry.createMany({
      data: [
        {
          type: "DESPESA",
          category: "FORNECEDOR",
          description: "Café Especial Torra Média (15kg)",
          counterparty: "Torrefação Mantiqueira",
          amount: 960.0,
          dueDate: today,
          status: "PAGO",
          paymentMethod: "PIX",
          paidAt: new Date(),
        },
        {
          type: "DESPESA",
          category: "FORNECEDOR",
          description: "Farinha Tipo 1 & Manteiga Extra",
          counterparty: "Moinho Ouro",
          amount: 680.0,
          dueDate: plus3,
          status: "PENDENTE",
          paymentMethod: "BOLETO",
        },
        {
          type: "RECEITA",
          category: "VENDAS_EXTRA",
          description: "Coffee Break Corporativo — 30 pessoas",
          counterparty: "Nexus Consultoria",
          amount: 1450.0,
          dueDate: plus3,
          status: "PAGO",
          paymentMethod: "PIX",
          paidAt: new Date(),
        },
      ],
    });
  }
}
