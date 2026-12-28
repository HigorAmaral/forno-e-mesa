export function normalizePhone(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) {
    return digits.slice(2);
  }
  return digits;
}

export function formatPhoneBR(value: string): string {
  const digits = normalizePhone(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isSafeProductImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 450_000) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return true;
  }
  return /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed);
}

export function buildTableQrPath(tableNumber: number, qrToken: string): string {
  return `/mesa/${tableNumber}?token=${encodeURIComponent(qrToken)}`;
}

export function resolveQrOrigin(params: {
  requestOrigin: string;
  lanIp?: string | null;
  customBaseUrl?: string | null;
}): string {
  const custom = params.customBaseUrl?.trim().replace(/\/+$/, "");
  if (custom && /^https?:\/\//i.test(custom)) {
    return custom;
  }
  try {
    const parsed = new URL(params.requestOrigin);
    const isLocalhost =
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1";
    if (isLocalhost && params.lanIp) {
      const portPart = parsed.port ? `:${parsed.port}` : "";
      return `${parsed.protocol}//${params.lanIp}${portPart}`;
    }
    return parsed.origin;
  } catch {
    return params.requestOrigin;
  }
}

export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const needsFormulaGuard = /^[=+\-@]/.test(raw);
  const safe = needsFormulaGuard ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
