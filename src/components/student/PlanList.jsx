import Link from "next/link";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

const KIND = {
  review: { icon: "↻", tone: "sky", label: "Review" },
  practice: { icon: "✎", tone: "forest", label: "Practice" },
  misconception: { icon: "⚠", tone: "crimson", label: "Fix misconception" },
  challenge: { icon: "★", tone: "ochre", label: "Challenge" },
  retention: { icon: "⏱", tone: "sage", label: "Retention" },
  diagnostic: { icon: "◎", tone: "forest", label: "Diagnostic" },
};

export function PlanList({ plan, showReasons = true }) {
  if (!plan?.items?.length) {
    return <p className="text-sm text-[var(--text-muted)]">No automated recommendations queued for this subject right now.</p>;
  }
  return (
    <ol className="space-y-3">
      {plan.items.map((item, i) => {
        const kind = KIND[item.kind] ?? KIND.practice;
        return (
          <li
            key={item.id}
            className={cn(
              "rounded-xl border p-4 transition",
              item.done ? "border-[var(--accent-sage)] bg-[var(--accent-sage-soft)]" : "border-[var(--border-subtle)] bg-[var(--bg-surface)]",
            )}
          >
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                  item.done ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]" : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
                )}
                aria-hidden
              >
                {item.done ? "✓" : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={cn("font-semibold text-[var(--text-primary)]", item.done && "line-through opacity-75")}>{item.title}</p>
                  <Badge tone={kind.tone}>{kind.label}</Badge>
                  <span className="text-xs text-[var(--text-muted)]">{item.minutes} min</span>
                </div>
                {showReasons && (
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    <span className="font-medium text-[var(--text-primary)]">Why:</span> {item.reason}
                  </p>
                )}
              </div>
              {!item.done && (
                <Link
                  href={item.href}
                  className="shrink-0 rounded-lg bg-[var(--accent-forest)] px-3 py-1.5 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-forest-hover)]"
                >
                  Start
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
