/**
 * Pure deterministic Genetics (Punnett Square + Hardy-Weinberg) & VSEPR Molecular Geometry engine.
 */

export function computePunnettSquare(parent1 = "Tt", parent2 = "Tt") {
  const p1 = String(parent1 || "Tt").trim().slice(0, 2);
  const p2 = String(parent2 || "Tt").trim().slice(0, 2);
  if (p1.length !== 2 || p2.length !== 2) {
    throw new Error("Enter 2-allele genotypes for both parents (e.g. Tt, TT, tt).");
  }
  const a1 = [p1[0], p1[1]];
  const a2 = [p2[0], p2[1]];
  const norm = (x, y) => {
    const sameLetter = x.toLowerCase() === y.toLowerCase();
    if (sameLetter && x !== y) return x === x.toUpperCase() ? `${x}${y}` : `${y}${x}`;
    return [x, y].sort().join("");
  };

  const grid = a1.map((r) => a2.map((c) => norm(r, c)));
  const counts = {};
  for (const row of grid) {
    for (const g of row) counts[g] = (counts[g] || 0) + 1;
  }
  const dominant = Object.values(counts).length
    ? Object.entries(counts).reduce((acc, [g, cnt]) => (/[A-Z]/.test(g) ? acc + cnt : acc), 0)
    : 0;
  const recessive = 4 - dominant;

  return {
    parent1: a1,
    parent2: a2,
    grid,
    counts,
    dominantCount: dominant,
    recessiveCount: recessive,
    phenotypicRatio: recessive === 0 ? "4:0" : dominant === 0 ? "0:4" : `${dominant}:${recessive}`,
  };
}

export function computeHardyWeinberg(pInput = 0.7) {
  const p = Math.max(0, Math.min(1, Number(pInput)));
  if (!Number.isFinite(p)) throw new Error("Allele frequency p must be between 0 and 1.");
  const q = Math.round((1 - p) * 10000) / 10000;
  const round4 = (v) => Math.round(v * 10000) / 10000;
  return {
    p: round4(p),
    q,
    p2: round4(p * p),
    pq2: round4(2 * p * q),
    q2: round4(q * q),
  };
}

export const VSEPR_GEOMETRIES = [
  {
    id: "linear",
    formula: "CO₂ / BeCl₂",
    steric: 2,
    lonePairs: 0,
    shape: "Linear",
    hybridization: "sp",
    angle: "180°",
    atoms: [
      { label: "C", x: 110, y: 70, center: true },
      { label: "O", x: 35, y: 70 },
      { label: "O", x: 185, y: 70 },
    ],
    bonds: [[0, 1], [0, 2]],
  },
  {
    id: "trigonal-planar",
    formula: "BF₃",
    steric: 3,
    lonePairs: 0,
    shape: "Trigonal Planar",
    hybridization: "sp²",
    angle: "120°",
    atoms: [
      { label: "B", x: 110, y: 78, center: true },
      { label: "F", x: 110, y: 20 },
      { label: "F", x: 58, y: 112 },
      { label: "F", x: 162, y: 112 },
    ],
    bonds: [[0, 1], [0, 2], [0, 3]],
  },
  {
    id: "bent-water",
    formula: "H₂O",
    steric: 4,
    lonePairs: 2,
    shape: "Bent (V-shaped)",
    hybridization: "sp³",
    angle: "104.5°",
    atoms: [
      { label: "O", x: 110, y: 54, center: true },
      { label: "H", x: 56, y: 106 },
      { label: "H", x: 164, y: 106 },
    ],
    bonds: [[0, 1], [0, 2]],
  },
  {
    id: "trigonal-pyramidal",
    formula: "NH₃",
    steric: 4,
    lonePairs: 1,
    shape: "Trigonal Pyramidal",
    hybridization: "sp³",
    angle: "107°",
    atoms: [
      { label: "N", x: 110, y: 52, center: true },
      { label: "H", x: 54, y: 104 },
      { label: "H", x: 110, y: 118 },
      { label: "H", x: 166, y: 104 },
    ],
    bonds: [[0, 1], [0, 2], [0, 3]],
  },
  {
    id: "tetrahedral",
    formula: "CH₄",
    steric: 4,
    lonePairs: 0,
    shape: "Tetrahedral",
    hybridization: "sp³",
    angle: "109.5°",
    atoms: [
      { label: "C", x: 110, y: 76, center: true },
      { label: "H", x: 110, y: 20 },
      { label: "H", x: 54, y: 108 },
      { label: "H", x: 166, y: 108 },
      { label: "H", x: 138, y: 124 },
    ],
    bonds: [[0, 1], [0, 2], [0, 3], [0, 4]],
  },
  {
    id: "octahedral",
    formula: "SF₆",
    steric: 6,
    lonePairs: 0,
    shape: "Octahedral",
    hybridization: "sp³d²",
    angle: "90°",
    atoms: [
      { label: "S", x: 110, y: 74, center: true },
      { label: "F", x: 110, y: 18 },
      { label: "F", x: 110, y: 130 },
      { label: "F", x: 46, y: 74 },
      { label: "F", x: 174, y: 74 },
      { label: "F", x: 72, y: 42 },
      { label: "F", x: 148, y: 106 },
    ],
    bonds: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6]],
  },
];

export function getVseprGeometry(id = "tetrahedral") {
  return VSEPR_GEOMETRIES.find((g) => g.id === id) || VSEPR_GEOMETRIES[4];
}
