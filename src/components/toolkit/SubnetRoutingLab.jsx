"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { parseIpv4Subnet, splitCidrSubnets, traceBellmanFord } from "@/engine/networkCalc";

const SAMPLE_NODES = ["R0", "R1", "R2", "R3", "R4"];
const SAMPLE_EDGES = [
  { u: "R0", v: "R1", w: 2 },
  { u: "R0", v: "R2", w: 5 },
  { u: "R1", v: "R2", w: 2 },
  { u: "R1", v: "R3", w: 6 },
  { u: "R2", v: "R3", w: 1 },
  { u: "R2", v: "R4", w: 7 },
  { u: "R3", v: "R4", w: 2 },
];

export function SubnetRoutingLab() {
  const [cidr, setCidr] = useState("192.168.10.75/26");
  const [splitBits, setSplitBits] = useState(2);
  const [bfPass, setBfPass] = useState(2);

  const parsed = useMemo(() => {
    try {
      return { ok: true, data: parseIpv4Subnet(cidr) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }, [cidr]);

  const subnets = useMemo(() => {
    try {
      return splitCidrSubnets(cidr, splitBits);
    } catch {
      return [];
    }
  }, [cidr, splitBits]);

  const bfRounds = useMemo(() => traceBellmanFord(SAMPLE_NODES, SAMPLE_EDGES, "R0"), []);
  const activeBf = bfRounds[Math.min(bfPass, bfRounds.length - 1)];

  return (
    <div className="space-y-6">
      {/* 1. IPv4 CIDR & VLSM Slicer */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">IPv4 CIDR Subnetting &amp; Binary Bitmask Inspector</h2>
            <p className="text-xs text-[var(--text-muted)]">Inspect network/host boundaries, wildcard masks, usable ranges, and VLSM subnet splits.</p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {["192.168.10.75/26", "10.20.4.19/22", "172.16.80.5/30"].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setCidr(ex)}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono hover:border-[var(--accent-forest)]"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <input
            value={cidr}
            onChange={(e) => setCidr(e.target.value)}
            aria-label="IPv4 CIDR block"
            className="w-60 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-sm"
          />
          <label className="flex items-center gap-1.5">
            Split subnets (+bits):
            <select
              value={splitBits}
              onChange={(e) => setSplitBits(Number(e.target.value))}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono"
            >
              {[1, 2, 3].map((b) => (
                <option key={b} value={b}>+{b} bit ({1 << b} subnets)</option>
              ))}
            </select>
          </label>
        </div>

        {!parsed.ok ? (
          <Notice tone="rose">{parsed.error}</Notice>
        ) : (
          <>
            <dl className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 font-mono text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="font-sans text-[var(--text-muted)]">Network ID</dt><dd className="font-semibold text-[var(--accent-forest)]">{parsed.data.networkId}/{parsed.data.prefix}</dd></div>
              <div><dt className="font-sans text-[var(--text-muted)]">Subnet Mask</dt><dd className="font-semibold">{parsed.data.mask}</dd></div>
              <div><dt className="font-sans text-[var(--text-muted)]">Usable Host Range</dt><dd className="font-semibold">{parsed.data.firstHost} – {parsed.data.lastHost}</dd></div>
              <div><dt className="font-sans text-[var(--text-muted)]">Directed Broadcast</dt><dd className="font-semibold">{parsed.data.broadcastIp}</dd></div>
              <div><dt className="font-sans text-[var(--text-muted)]">Wildcard Mask</dt><dd>{parsed.data.wildcard}</dd></div>
              <div><dt className="font-sans text-[var(--text-muted)]">Usable Hosts / Total</dt><dd>{parsed.data.usableHosts} / {parsed.data.totalAddresses}</dd></div>
              <div className="sm:col-span-2"><dt className="font-sans text-[var(--text-muted)]">Binary IP / Mask</dt><dd className="text-[11px]">{parsed.data.binaryIp}<br />{parsed.data.binaryMask}</dd></div>
            </dl>

            {subnets.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-[var(--border-subtle)] font-sans text-[var(--text-muted)]">
                    <tr>
                      <th className="py-1.5 pr-3">Subnet #</th>
                      <th className="py-1.5 pr-3">CIDR Block</th>
                      <th className="py-1.5 pr-3">Usable Host Range</th>
                      <th className="py-1.5 pr-3">Broadcast</th>
                      <th className="py-1.5">Hosts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {subnets.map((sub, i) => (
                      <tr key={sub.networkId}>
                        <td className="py-1.5 pr-3 font-sans">#{i + 1}</td>
                        <td className="py-1.5 pr-3 font-semibold text-[var(--accent-forest)]">{sub.networkId}/{sub.prefix}</td>
                        <td className="py-1.5 pr-3">{sub.firstHost} – {sub.lastHost}</td>
                        <td className="py-1.5 pr-3">{sub.broadcastIp}</td>
                        <td className="py-1.5">{sub.usableHosts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>

      {/* 2. Bellman-Ford Distance Vector Relaxation Trace */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Bellman-Ford Distance Vector Routing Trace (Source R0)</h2>
            <p className="text-xs text-[var(--text-muted)]">{activeBf.note}</p>
          </div>
          <div className="flex gap-1.5">
            {bfRounds.map((r) => (
              <button
                key={r.round}
                type="button"
                onClick={() => setBfPass(r.round)}
                className={`rounded border px-2.5 py-1 text-xs font-mono ${bfPass === r.round ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]" : "border-[var(--border-subtle)] bg-[var(--bg-paper)]"}`}
              >
                Pass {r.round}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {SAMPLE_EDGES.map((e) => (
            <Badge key={`${e.u}-${e.v}`} tone="slate">{e.u} ↔ {e.v} (w={e.w})</Badge>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-5">
          {SAMPLE_NODES.map((n) => (
            <div key={n} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 font-mono text-xs">
              <p className="font-semibold text-[var(--text-primary)]">{n}</p>
              <p className="mt-1 text-[var(--accent-forest)]">
                cost = {activeBf.dist[n] === Infinity ? "∞" : activeBf.dist[n]}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">next hop: {activeBf.nextHop[n] || "—"}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
