import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { StoreSettingsUpdateSchema } from "@/lib/schemas";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { getOrCreateSettings, serializeStoreSettings } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  const s = await getOrCreateSettings();
  return NextResponse.json({ storeSettings: serializeStoreSettings(s) });
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = StoreSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Configurações inválidas." }, { status: 400 });
    }
    const updated = await prisma.storeSettings.upsert({
      where: { id: 1 },
      update: parsed.data,
      create: { id: 1, ...parsed.data },
    });
    await recordAuditLog({
      actorName: auth.session.name,
      actorRole: auth.session.role,
      action: "ATUALIZAR_CONFIGURACOES",
      entity: "StoreSettings",
      entityId: 1,
    });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ storeSettings: serializeStoreSettings(updated) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao salvar configurações.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
