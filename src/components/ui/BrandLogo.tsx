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
        className={`flex shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white ${
          compact ? "h-8 w-8" : "h-10 w-10"
        }`}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className={compact ? "h-5 w-5" : "h-6 w-6"}
        >
          {/* Oven arch + scored artisan sourdough loaf */}
          <path
            d="M5 25V15.5C5 9.7 9.92 5 16 5C22.08 5 27 9.7 27 15.5V25H5Z"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 21.5C9.5 17.9 12.41 15 16 15C19.59 15 22.5 17.9 22.5 21.5H9.5Z"
            fill="currentColor"
          />
          <path
            d="M13.6 17.2L14.9 19.6M16.9 16.9L18.1 19.4"
            stroke="var(--accent-primary)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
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
