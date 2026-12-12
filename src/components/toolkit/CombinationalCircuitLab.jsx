"use client";

import { useState } from "react";
import { Badge, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

const CIRCUITS = [
  {
    id: "half-adder",
    name: "Half Adder",
    formula: "Sum = A ⊕ B · Carry = A · B",
    inputs: ["A", "B"],
  },
  {
    id: "full-adder",
    name: "Full Adder",
    formula: "Sum = (A ⊕ B) ⊕ Cin · Cout = (A · B) + Cin · (A ⊕ B)",
    inputs: ["A", "B", "Cin"],
  },
  {
    id: "mux-2to1",
    name: "2:1 Multiplexer",
    formula: "Y = (D0 · Sel') + (D1 · Sel)",
    inputs: ["D0", "D1", "Sel"],
  },
  {
    id: "eq-2bit",
    name: "2-Bit Equality Comparator",
    formula: "EQ = (A1 ⊙ B1) · (A0 ⊙ B0)",
    inputs: ["A1", "A0", "B1", "B0"],
  },
];

function evaluateCircuit(circuitId, state) {
  const b = (k) => (state[k] ? 1 : 0);
  if (circuitId === "half-adder") {
    const a = b("A");
    const c = b("B");
    return {
      wires: { A: a, B: c },
      gates: [
        { id: "XOR1", label: "XOR", x: 250, y: 72, val: a ^ c },
        { id: "AND1", label: "AND", x: 250, y: 152, val: a & c },
      ],
      outputs: [
        { label: "Sum", y: 72, val: a ^ c },
        { label: "Carry", y: 152, val: a & c },
      ],
      segments: [
        { d: "M 95 60 H 190 V 64 H 215", val: a },
        { d: "M 95 160 H 165 V 80 H 215", val: c },
        { d: "M 135 60 V 144 H 215", val: a },
        { d: "M 165 160 H 215", val: c },
        { d: "M 285 72 H 445", val: a ^ c },
        { d: "M 285 152 H 445", val: a & c },
      ],
      inputPins: [
        { name: "A", y: 60, val: a },
        { name: "B", y: 160, val: c },
      ],
    };
  }

  if (circuitId === "full-adder") {
    const a = b("A");
    const bb = b("B");
    const cin = b("Cin");
    const p1 = a ^ bb;
    const g1 = a & bb;
    const sum = p1 ^ cin;
    const g2 = cin & p1;
    const cout = g1 | g2;
    return {
      wires: { A: a, B: bb, Cin: cin, p1, g1, g2 },
      gates: [
        { id: "XOR1", label: "XOR₁", x: 215, y: 58, val: p1 },
        { id: "AND1", label: "AND₁", x: 215, y: 168, val: g1 },
        { id: "XOR2", label: "XOR₂", x: 355, y: 70, val: sum },
        { id: "AND2", label: "AND₂", x: 325, y: 125, val: g2 },
        { id: "OR1", label: "OR", x: 425, y: 150, val: cout },
      ],
      outputs: [
        { label: "Sum", y: 70, val: sum },
        { label: "Cout", y: 150, val: cout },
      ],
      segments: [
        { d: "M 90 48 H 180", val: a },
        { d: "M 90 105 H 145 V 68 H 180", val: bb },
        { d: "M 130 48 V 158 H 180", val: a },
        { d: "M 145 105 V 178 H 180", val: bb },
        { d: "M 250 58 H 320 V 62 H 322", val: p1 },
        { d: "M 90 175 H 275 V 133 H 290", val: cin },
        { d: "M 275 133 V 80 H 322", val: cin },
        { d: "M 270 58 V 117 H 290", val: p1 },
        { d: "M 360 125 H 385 V 142 H 392", val: g2 },
        { d: "M 250 168 H 370 V 158 H 392", val: g1 },
        { d: "M 390 70 H 475", val: sum },
        { d: "M 460 150 H 475", val: cout },
      ],
      inputPins: [
        { name: "A", y: 48, val: a },
        { name: "B", y: 105, val: bb },
        { name: "Cin", y: 175, val: cin },
      ],
    };
  }

  if (circuitId === "mux-2to1") {
    const d0 = b("D0");
    const d1 = b("D1");
    const sel = b("Sel");
    const nsel = sel ^ 1;
    const t0 = d0 & nsel;
    const t1 = d1 & sel;
    const yOut = t0 | t1;
    return {
      wires: { D0: d0, D1: d1, Sel: sel, nsel, t0, t1 },
      gates: [
        { id: "NOT1", label: "NOT", x: 185, y: 92, val: nsel },
        { id: "AND0", label: "AND₀", x: 295, y: 65, val: t0 },
        { id: "AND1", label: "AND₁", x: 295, y: 155, val: t1 },
        { id: "OR1", label: "OR", x: 410, y: 110, val: yOut },
      ],
      outputs: [{ label: "Y", y: 110, val: yOut }],
      segments: [
        { d: "M 90 54 H 260", val: d0 },
        { d: "M 90 145 H 260", val: d1 },
        { d: "M 90 185 H 140 V 92 H 152", val: sel },
        { d: "M 140 185 H 235 V 165 H 260", val: sel },
        { d: "M 218 92 H 242 V 75 H 260", val: nsel },
        { d: "M 330 65 H 355 V 100 H 376", val: t0 },
        { d: "M 330 155 H 355 V 120 H 376", val: t1 },
        { d: "M 445 110 H 485", val: yOut },
      ],
      inputPins: [
        { name: "D0", y: 54, val: d0 },
        { name: "D1", y: 145, val: d1 },
        { name: "Sel", y: 185, val: sel },
      ],
    };
  }

  const a1 = b("A1");
  const a0 = b("A0");
  const b1 = b("B1");
  const b0 = b("B0");
  const eq1 = a1 === b1 ? 1 : 0;
  const eq0 = a0 === b0 ? 1 : 0;
  const eq = eq1 & eq0;
  return {
    wires: { A1: a1, A0: a0, B1: b1, B0: b0, eq1, eq0 },
    gates: [
      { id: "XNOR1", label: "XNOR₁", x: 255, y: 65, val: eq1 },
      { id: "XNOR0", label: "XNOR₀", x: 255, y: 155, val: eq0 },
      { id: "AND", label: "AND", x: 390, y: 110, val: eq },
    ],
    outputs: [{ label: "EQ", y: 110, val: eq }],
    segments: [
      { d: "M 90 46 H 190 V 55 H 220", val: a1 },
      { d: "M 90 88 H 190 V 75 H 220", val: b1 },
      { d: "M 90 136 H 190 V 145 H 220", val: a0 },
      { d: "M 90 178 H 190 V 165 H 220", val: b0 },
      { d: "M 290 65 H 335 V 100 H 355", val: eq1 },
      { d: "M 290 155 H 335 V 120 H 355", val: eq0 },
      { d: "M 425 110 H 480", val: eq },
    ],
    inputPins: [
      { name: "A1", y: 46, val: a1 },
      { name: "B1", y: 88, val: b1 },
      { name: "A0", y: 136, val: a0 },
      { name: "B0", y: 178, val: b0 },
    ],
  };
}

export function CombinationalCircuitLab() {
  const [circuitId, setCircuitId] = useState("full-adder");
  const [bits, setBits] = useState({ A: 1, B: 0, Cin: 1, D0: 0, D1: 1, Sel: 1, A1: 1, A0: 0, B1: 1, B0: 0 });

  const circuit = CIRCUITS.find((c) => c.id === circuitId) || CIRCUITS[0];
  const sim = evaluateCircuit(circuitId, bits);

  const toggleBit = (name) => setBits((prev) => ({ ...prev, [name]: prev[name] ? 0 : 1 }));

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Interactive Combinational Logic Simulator
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Toggle input pins to watch gate outputs and wire signal propagation update live.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CIRCUITS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCircuitId(c.id)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium",
                circuitId === c.id
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2">
        <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">Inputs:</span>
        {circuit.inputs.map((pin) => {
          const val = bits[pin] ? 1 : 0;
          return (
            <button
              key={pin}
              type="button"
              aria-pressed={val === 1}
              onClick={() => toggleBit(pin)}
              className={cn(
                "rounded-md border px-2.5 py-1 font-mono text-xs font-semibold",
                val === 1
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
              )}
            >
              {pin} = {val}
            </button>
          );
        })}
        <span className="ml-auto font-mono text-xs text-[var(--text-secondary)]">{circuit.formula}</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        <svg viewBox="0 0 560 215" className="w-full max-w-[680px]" role="img" aria-label={`${circuit.name} logic gate diagram`}>
          {sim.segments.map((seg, i) => (
            <path
              key={i}
              d={seg.d}
              fill="none"
              stroke={seg.val ? "var(--accent-forest)" : "var(--border-strong)"}
              strokeWidth={seg.val ? 2.6 : 1.5}
              strokeDasharray={seg.val ? undefined : "4 3"}
            />
          ))}

          {sim.inputPins.map((pin) => (
            <g key={pin.name} transform={`translate(22, ${pin.y})`}>
              <rect
                x="0"
                y="-12"
                width="68"
                height="24"
                rx="5"
                fill={pin.val ? "var(--accent-forest)" : "var(--bg-subtle)"}
                stroke="var(--border-strong)"
              />
              <text
                x="34"
                y="4"
                textAnchor="middle"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="700"
                fill={pin.val ? "var(--text-on-accent)" : "var(--text-primary)"}
              >
                {pin.name}: {pin.val}
              </text>
            </g>
          ))}

          {sim.gates.map((gate) => (
            <g key={gate.id} transform={`translate(${gate.x}, ${gate.y})`}>
              <rect
                x="-34"
                y="-17"
                width="68"
                height="34"
                rx="8"
                fill={gate.val ? "var(--accent-sage)" : "var(--bg-subtle)"}
                stroke={gate.val ? "var(--accent-forest)" : "var(--border-strong)"}
                strokeWidth={gate.val ? 2 : 1.2}
              />
              <text
                x="0"
                y="-1"
                textAnchor="middle"
                fontSize="10"
                fontFamily="monospace"
                fontWeight="700"
                fill={gate.val ? "#161918" : "var(--text-primary)"}
              >
                {gate.label}
              </text>
              <text
                x="0"
                y="11"
                textAnchor="middle"
                fontSize="9"
                fontFamily="monospace"
                fill={gate.val ? "#161918" : "var(--text-muted)"}
              >
                out={gate.val}
              </text>
            </g>
          ))}

          {sim.outputs.map((out) => (
            <g key={out.label} transform={`translate(475, ${out.y})`}>
              <rect
                x="0"
                y="-13"
                width="74"
                height="26"
                rx="6"
                fill={out.val ? "var(--accent-ochre)" : "var(--bg-subtle)"}
                stroke={out.val ? "var(--accent-forest)" : "var(--border-strong)"}
                strokeWidth="1.5"
              />
              <text
                x="37"
                y="4"
                textAnchor="middle"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="700"
                fill={out.val ? "#161918" : "var(--text-primary)"}
              >
                {out.label}={out.val}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap gap-2">
        {sim.outputs.map((out) => (
          <Badge key={out.label} tone={out.val ? "forest" : "neutral"}>
            {out.label} = {out.val}
          </Badge>
        ))}
        <span className="font-mono text-[11px] text-[var(--text-muted)] self-center">
          Solid green wire = logic HIGH (1) · Dashed wire = logic LOW (0)
        </span>
      </div>
    </Card>
  );
}
