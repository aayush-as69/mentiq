import Link from "next/link";
import { BooleanKmapVisualizer } from "@/components/toolkit/BooleanKmapVisualizer";
import { DsaVisualizers } from "@/components/toolkit/DsaVisualizers";
import { SqlSandbox } from "@/components/toolkit/SqlSandbox";
import { ButtonLink, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

export const metadata = { title: "Engineering Toolkit & Interactive Labs" };

const LABS = [
  { id: "dsa", label: "Data Structures & Algorithms", desc: "Arrays, Trees, Heaps, Graphs, Sorting, Searching & Hashing" },
  { id: "sql", label: "SQL Query Sandbox", desc: "Isolated in-memory PostgreSQL workspace for JOINs, GROUP BY & subqueries" },
  { id: "boolean", label: "Boolean Algebra & K-Maps", desc: "Quine-McCluskey minimization, Truth Tables & Logic Gate lab" },
];

export default async function ToolkitPage({ searchParams }) {
  const params = await searchParams;
  const mod = typeof params.module === "string" ? params.module : "array";
  const activeLab = mod === "sql" ? "sql" : mod === "boolean" ? "boolean" : "dsa";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Engineering Toolkit"
        title={
          activeLab === "sql"
            ? "SQL Query Practice Sandbox"
            : activeLab === "boolean"
              ? "Boolean Algebra & Karnaugh Map Lab"
              : "Data Structures & Algorithms Interactive Lab"
        }
        description="Modular interactive computer science and engineering tools running locally offline."
        actions={<ButtonLink href="/practice" variant="secondary">Practise related questions →</ButtonLink>}
      />

      <nav aria-label="Toolkit modules" className="grid gap-2.5 sm:grid-cols-3">
        {LABS.map((lab) => (
          <Link
            key={lab.id}
            href={`/toolkit?module=${lab.id === "dsa" ? "array" : lab.id}`}
            className={cn(
              "rounded-xl border px-4 py-3 transition",
              activeLab === lab.id
                ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]",
            )}
          >
            <p className="font-display text-sm font-semibold">{lab.label}</p>
            <p className={cn("mt-0.5 text-xs", activeLab === lab.id ? "text-[var(--text-on-accent)]/85" : "text-[var(--text-muted)]")}>
              {lab.desc}
            </p>
          </Link>
        ))}
      </nav>

      {activeLab === "sql" ? (
        <SqlSandbox />
      ) : activeLab === "boolean" ? (
        <BooleanKmapVisualizer />
      ) : (
        <DsaVisualizers initialModule={mod} />
      )}
    </div>
  );
}
