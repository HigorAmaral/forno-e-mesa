import { Flame } from "lucide-react";

export function BrandLogo({
  storeName = "Forno & Mesa",
  subtitle,
  light = false,
  compact = false,
}: {
  storeName?: string;
  subtitle?: string;
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-white shadow-sm ${
          compact ? "h-8 w-8" : "h-10 w-10"
        }`}
      >
        <Flame className={compact ? "h-4 w-4" : "h-5 w-5"} strokeWidth={2.2} />
      </div>
      <div className="min-w-0 leading-tight">
        <p
          className={`font-display truncate font-bold ${compact ? "text-base" : "text-lg"} ${
            light ? "text-white" : "text-[var(--text-primary)]"
          }`}
        >
          {storeName}
        </p>
        {subtitle && (
          <p
            className={`truncate text-[11px] ${
              light ? "text-stone-300" : "text-[var(--text-muted)]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
