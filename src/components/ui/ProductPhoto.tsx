"use client";

import { useState } from "react";
import { CakeSlice, Coffee, Croissant, UtensilsCrossed } from "lucide-react";

export async function compressImageFileToDataUrl(
  file: File,
  maxSize = 800,
  quality = 0.82,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo JPG, PNG ou WebP válido.");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("A imagem deve ter no máximo 8 MB.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível carregar a imagem."));
      el.src = objectUrl;
    });
    const ratio = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.width || maxSize) * ratio));
    canvas.height = Math.max(1, Math.round((img.height || maxSize) * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Falha ao processar imagem.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let dataUrl = canvas.toDataURL("image/webp", quality);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProductPhoto({
  src,
  alt,
  sector = "RESTAURANTE",
  className = "h-24 w-28",
}: {
  src?: string | null;
  alt: string;
  sector?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = src?.trim() || null;

  if (url && failed !== url) {
    return (
      <div className={`relative shrink-0 overflow-hidden rounded-lg bg-[var(--bg-elevated)] ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(url)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const s = sector.toUpperCase();
  const Icon = s.includes("PADARIA")
    ? Croissant
    : s.includes("CONFEITARIA")
      ? CakeSlice
      : s.includes("BEBIDA") || s.includes("COMBO")
        ? Coffee
        : UtensilsCrossed;

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] text-[var(--accent-primary)] ${className}`}
    >
      <Icon className="h-6 w-6 opacity-80" />
    </div>
  );
}
