import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Upload de imagens de produto para Vercel Blob (quando BLOB_READ_WRITE_TOKEN estiver definido).
 * Caso não esteja configurado, retorna 501 para o frontend usar fallback local comprimido.
 */
export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;

  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      {
        configured: false,
        error: "Storage externo não configurado (defina BLOB_READ_WRITE_TOKEN).",
      },
      { status: 501 },
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Envie um arquivo de imagem." }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Formato inválido. Use JPG, PNG, WebP ou GIF." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Imagem muito grande (máx. 4 MB)." }, { status: 400 });
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-60) || "produto.jpg";
    const key = `products/${Date.now()}-${safeName}`;
    const res = await fetch(`https://blob.vercel-storage.com/${encodeURIComponent(key)}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": file.type,
        "x-add-random-suffix": "1",
      },
      body: await file.arrayBuffer(),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Falha ao enviar imagem para o storage." }, { status: 502 });
    }
    const payload = (await res.json()) as { url?: string };
    if (!payload.url) {
      return NextResponse.json({ error: "Resposta inválida do storage." }, { status: 502 });
    }
    return NextResponse.json({ url: payload.url, configured: true }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao processar upload.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
