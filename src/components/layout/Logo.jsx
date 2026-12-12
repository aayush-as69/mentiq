import Link from "next/link";

export function Logo({ href = "/", compact = false }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="mentiq home">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden className="shrink-0">
        <rect width="32" height="32" rx="7" fill="var(--accent-forest)" />
        <path
          d="M8 22V10l8 7.5L24 10v12"
          fill="none"
          stroke="#F5F3ED"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="8.5" r="2" fill="var(--accent-ochre)" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]">mentiq</span>
          <span className="mt-0.5 text-[10px] tracking-wide text-[var(--text-muted)]">academic workspace</span>
        </span>
      )}
    </Link>
  );
}
