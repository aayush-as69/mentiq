"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/format";

export function NavLinks({ items, compact = false, onNavigate }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="space-y-0.5">
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                title={compact ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm font-medium transition",
                  active
                    ? "border-l-2 border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] text-[var(--accent-forest)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                )}
              >
                <span className="truncate">{compact ? item.label.slice(0, 2) : item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
