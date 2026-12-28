const DEFAULT_LOGO_URL = "/images/brand/logo-forno-e-mesa.png";

export function BrandLogo({
  storeName = "Forno & Mesa",
  subtitle,
  logoUrl,
  light = false,
  compact = false,
}: {
  storeName?: string;
  subtitle?: string;
  logoUrl?: string | null;
  light?: boolean;
  compact?: boolean;
}) {
  const src = logoUrl?.trim() || DEFAULT_LOGO_URL;

  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`shrink-0 overflow-hidden rounded-lg bg-[#ca3225] shadow-xs ${
          compact ? "h-8 w-8" : "h-10 w-10"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={storeName}
          className="h-full w-full object-cover"
        />
      </div>
      <div className="min-w-0 leading-tight">
        <p
          className={`font-brand truncate font-bold ${compact ? "text-[17px]" : "text-xl"} ${
            light ? "text-white" : "text-[var(--text-primary)]"
          }`}
        >
          {storeName}
        </p>
        {subtitle && (
          <p
            className={`truncate text-[11px] font-medium ${
              light ? "text-zinc-400" : "text-[var(--text-muted)]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
