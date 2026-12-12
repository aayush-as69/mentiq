import Link from "next/link";
import { cn } from "@/lib/format";

export function Card({ className, children, as: Tag = "section", ...rest }) {
  return (
    <Tag
      className={cn(
        "rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(35,39,37,0.04)]",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

const TONES = {
  slate: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  neutral: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  emerald: "bg-[var(--accent-sage-soft)] text-[var(--accent-forest)]",
  sage: "bg-[var(--accent-sage-soft)] text-[var(--accent-forest)]",
  rose: "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]",
  crimson: "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]",
  amber: "bg-[var(--accent-ochre-soft)] text-[var(--text-primary)]",
  ochre: "bg-[var(--accent-ochre-soft)] text-[var(--text-primary)]",
  sky: "bg-[var(--accent-sky-soft)] text-[var(--accent-sky)]",
  info: "bg-[var(--accent-sky-soft)] text-[var(--accent-sky)]",
  indigo: "bg-[var(--accent-sage-soft)] text-[var(--accent-forest)]",
  forest: "bg-[var(--accent-forest)] text-[var(--accent-forest-fg)]",
};

export function Badge({ tone = "slate", children, className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
        TONES[tone] ?? TONES.slate,
        className,
      )}
    >
      {children}
    </span>
  );
}

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50";
const VARIANTS = {
  primary: "bg-[var(--accent-forest)] text-[var(--accent-forest-fg)] hover:bg-[var(--accent-forest-hover)]",
  secondary: "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
  ghost: "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
  danger: "bg-[var(--accent-crimson)] text-white hover:opacity-90",
  dark: "bg-[var(--text-primary)] text-[var(--bg-paper)] hover:opacity-90",
};

export function Button({ variant = "primary", className, ...props }) {
  return <button className={cn(BUTTON_BASE, VARIANTS[variant], className)} {...props} />;
}

export function ButtonLink({ href, variant = "primary", className, children, ...props }) {
  return (
    <Link href={href} className={cn(BUTTON_BASE, VARIANTS[variant], className)} {...props}>
      {children}
    </Link>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-sage)]">{eyebrow}</p>
        )}
        <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-[2.15rem]">
          {title}
        </h1>
        {description && <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, action, hint }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{children}</h2>
        {hint && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub, tone = "slate" }) {
  const color = {
    slate: "text-[var(--text-primary)]",
    emerald: "text-[var(--accent-sage)]",
    rose: "text-[var(--accent-crimson)]",
    indigo: "text-[var(--accent-forest)]",
    amber: "text-[var(--accent-ochre)]",
  }[tone];
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p className={cn("font-display mt-1 text-2xl font-semibold tabular-nums sm:text-3xl", color)}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sub}</p>}
    </Card>
  );
}

export function EmptyState({ title, body, action, icon = "◌" }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-10 text-center">
      <div
        aria-hidden
        className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-lg text-[var(--accent-forest)]"
      >
        {icon}
      </div>
      <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">{title}</h3>
      {body && <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">{body}</p>}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", body, onRetry }) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-lg rounded-xl border border-[var(--accent-crimson)]/40 bg-[var(--accent-crimson-soft)] px-6 py-8 text-center"
    >
      <h2 className="font-display text-xl font-semibold text-[var(--accent-crimson)]">{title}</h2>
      <p className="mt-2 text-sm text-[var(--text-primary)]">
        {body ?? "Try again in a moment. If the problem continues, check Settings → Storage & Logs."}
      </p>
      {onRetry && (
        <Button variant="danger" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div aria-hidden className={cn("animate-pulse rounded-lg bg-[var(--bg-subtle)]", className)} />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function Notice({ tone = "indigo", title, children }) {
  const styles = {
    indigo: "border-[var(--accent-sage)]/40 bg-[var(--accent-sage-soft)] text-[var(--text-primary)]",
    info: "border-[var(--accent-sky)]/40 bg-[var(--accent-sky-soft)] text-[var(--text-primary)]",
    amber: "border-[var(--accent-ochre)]/50 bg-[var(--accent-ochre-soft)] text-[var(--text-primary)]",
    ochre: "border-[var(--accent-ochre)]/50 bg-[var(--accent-ochre-soft)] text-[var(--text-primary)]",
    rose: "border-[var(--accent-crimson)]/40 bg-[var(--accent-crimson-soft)] text-[var(--text-primary)]",
    crimson: "border-[var(--accent-crimson)]/40 bg-[var(--accent-crimson-soft)] text-[var(--text-primary)]",
    emerald: "border-[var(--accent-sage)]/50 bg-[var(--accent-sage-soft)] text-[var(--text-primary)]",
    sage: "border-[var(--accent-sage)]/50 bg-[var(--accent-sage-soft)] text-[var(--text-primary)]",
  };
  const isError = tone === "rose" || tone === "crimson";
  return (
    <div
      role={isError ? "alert" : undefined}
      className={cn("rounded-lg border px-4 py-3 text-sm", styles[tone] ?? styles.indigo)}
    >
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-0.5 text-[var(--text-secondary)]" : ""}>{children}</div>
    </div>
  );
}
