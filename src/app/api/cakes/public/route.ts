import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth-crypto";
import { prisma } from "@/lib/prisma";
import { ensureSeeded } from "@/lib/seed";
import { generateCakeCode } from "@/lib/workspace-service";

export const dynamic = "force-dynamic";

const PublicCakeRequestSchema = z.object({
  customerName: z.string().min(2, "Informe seu nome completo.").max(120),
  customerPhone: z.string().min(8, "Informe um WhatsApp válido.").max(40),
  title: z.string().min(3, "Informe o título ou ocasião do bolo.").max(160),
  weightKg: z.number().min(1).max(15),
  flavor: z.string().min(2).max(120),
  filling: z.string().min(2).max(120),
  themeNotes: z.string().max(400).optional(),
  deliveryDate: z.string().min(8, "Selecione a data desejada.").max(30),
  deliverySlot: z.string().min(3).max(20).default("14:00"),
});

const PRICE_PER_KG_BRL = 115;

function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`pub-cake:${ip}`, 8, 60_000 * 10);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Muitas solicitações seguidas. Tente novamente em alguns minutos." },
      { status: 429 },
    );
  }

  try {
    await ensureSeeded();
    const parsed = PublicCakeRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados da encomenda inválidos." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const isPremiumFilling = /pistache|frutas vermelhas|avelã|nozes/i.test(d.filling);
    const kgRate = isPremiumFilling ? PRICE_PER_KG_BRL + 20 : PRICE_PER_KG_BRL;
    const estimatedTotal = Math.round(d.weightKg * kgRate);

    const code = await generateCakeCode();
    const cake = await prisma.cakeCustomOrder.create({
      data: {
        code,
        customerName: d.customerName.trim(),
        customerPhone: d.customerPhone.trim(),
        title: d.title.trim(),
        weightKg: d.weightKg,
        flavor: d.flavor.trim(),
        filling: d.filling.trim(),
        themeNotes: d.themeNotes?.trim() || null,
        deliveryDate: d.deliveryDate.trim(),
        deliverySlot: d.deliverySlot.trim(),
        totalPrice: estimatedTotal,
        depositPaid: 0,
        status: "ORCAMENTO",
      },
    });

    return NextResponse.json({ cake }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao enviar encomenda.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
