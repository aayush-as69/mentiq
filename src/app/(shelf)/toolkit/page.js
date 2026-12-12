import Link from "next/link";
import { BooleanKmapVisualizer } from "@/components/toolkit/BooleanKmapVisualizer";
import { ControlChemistryLab } from "@/components/toolkit/ControlChemistryLab";
import { DsaVisualizers } from "@/components/toolkit/DsaVisualizers";
import { MlMetricsLab } from "@/components/toolkit/MlMetricsLab";
import { NumericalPlotter } from "@/components/toolkit/NumericalPlotter";
import { OsTimelineVisualizer } from "@/components/toolkit/OsTimelineVisualizer";
import { SignalsBodeLab } from "@/components/toolkit/SignalsBodeLab";
import { SqlSandbox } from "@/components/toolkit/SqlSandbox";
import { SubnetRoutingLab } from "@/components/toolkit/SubnetRoutingLab";
import { ButtonLink, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

export const metadata = { title: "Engineering Toolkit & Interactive Labs" };

const LABS = [
  { id: "dsa", label: "Data Structures & Algorithms", desc: "Arrays, Trees, Heaps, Graphs, Sorting, Searching & Hashing" },
  { id: "os", label: "OS Timelines & Paging", desc: "FCFS, SJF, SRTF, Round Robin Gantt charts & Page Replacement" },
  { id: "sql", label: "SQL Query Sandbox", desc: "Isolated in-memory PostgreSQL workspace for JOINs, GROUP BY & subqueries" },
  { id: "boolean", label: "Boolean K-Maps & Circuits", desc: "Quine-McCluskey minimization, Truth Tables & Combinational SVG Circuits" },
  { id: "network", label: "IPv4 CIDR & Routing Lab", desc: "Subnet mask slicing, VLSM host blocks & Bellman-Ford relaxation" },
  { id: "numerical", label: "Numerical Methods Plotter", desc: "Safe formula parser, Bisection, Newton-Raphson & Simpson quadrature" },
  { id: "signals", label: "Signals, DFT & Bode Lab", desc: "Multi-tone DFT spectra, Nyquist aliasing & 1st/2nd-order Bode plots" },
  { id: "stem", label: "Control, Bio & Chem Lab", desc: "2nd-order PID, Routh-Hurwitz, equation balancer, Punnett & VSEPR" },
  { id: "ml", label: "Machine Learning Lab", desc: "Gradient descent MSE convergence, Ridge L2 & Confusion Matrix F1" },
];

const LAB_TITLES = {
  os: "Operating Systems Scheduling & Memory Lab",
  sql: "SQL Query Practice Sandbox",
  boolean: "Boolean Algebra, K-Map & Logic Circuit Lab",
  network: "IPv4 Subnetting & Distance-Vector Routing Lab",
  numerical: "Numerical Methods Root & Integral Plotter",
  signals: "Signals, DFT Spectrum & Bode Response Lab",
  stem: "Control Systems, Genetics & Stoichiometry STEM Lab",
  ml: "Machine Learning Gradient Descent & Metrics Lab",
  dsa: "Data Structures & Algorithms Interactive Lab",
};

export default async function ToolkitPage({ searchParams }) {
  const params = await searchParams;
  const mod = typeof params.module === "string" ? params.module : "array";
  const activeLab = LABS.some((l) => l.id === mod) ? mod : "dsa";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Engineering Toolkit"
        title={LAB_TITLES[activeLab]}
        description="Modular interactive computer science and engineering tools running locally offline."
        actions={<ButtonLink href="/practice" variant="secondary">Practise related questions →</ButtonLink>}
      />

      <nav aria-label="Toolkit modules" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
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

      {activeLab === "os" ? (
        <OsTimelineVisualizer />
      ) : activeLab === "sql" ? (
        <SqlSandbox />
      ) : activeLab === "boolean" ? (
        <BooleanKmapVisualizer />
      ) : activeLab === "network" ? (
        <SubnetRoutingLab />
      ) : activeLab === "numerical" ? (
        <NumericalPlotter />
      ) : activeLab === "signals" ? (
        <SignalsBodeLab />
      ) : activeLab === "stem" ? (
        <ControlChemistryLab />
      ) : activeLab === "ml" ? (
        <MlMetricsLab />
      ) : (
        <DsaVisualizers initialModule={mod} />
      )}
    </div>
  );
}
