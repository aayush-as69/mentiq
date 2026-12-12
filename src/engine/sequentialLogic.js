/**
 * Pure sequential flip-flop & ripple counter clock-edge simulator.
 * Evaluates rising-edge-triggered D, JK, SR, and 4-bit async ripple counter waveforms.
 */

export function simulateSequentialWaveforms(mode = "d-ff", inputsA = [1, 0, 1, 1, 0, 0, 1, 0], inputsB = [0, 1, 0, 1, 1, 0, 0, 1]) {
  const len = Math.max(4, Math.min(12, inputsA.length));
  const cycles = [];

  if (mode === "ripple-4bit") {
    let count = 0;
    for (let i = 0; i < len; i += 1) {
      count = (count + 1) & 0x0f;
      cycles.push({
        cycle: i + 1,
        clk: 1,
        q: (count >> 0) & 1,
        q1: (count >> 1) & 1,
        q2: (count >> 2) & 1,
        q3: (count >> 3) & 1,
        count,
        note: `Count = ${count} (${count.toString(2).padStart(4, "0")})`,
      });
    }
    return { mode, cycles };
  }

  let q = 0;
  for (let i = 0; i < len; i += 1) {
    const a = inputsA[i] ? 1 : 0;
    const b = inputsB[i] ? 1 : 0;
    let note = "Hold";

    if (mode === "d-ff") {
      q = a;
      note = `D=${a} -> Q=${q}`;
    } else if (mode === "jk-ff") {
      if (a === 0 && b === 0) {
        note = "J=0, K=0 -> Hold";
      } else if (a === 1 && b === 0) {
        q = 1;
        note = "J=1, K=0 -> Set";
      } else if (a === 0 && b === 1) {
        q = 0;
        note = "J=0, K=1 -> Reset";
      } else {
        q = q ? 0 : 1;
        note = "J=1, K=1 -> Toggle";
      }
    } else {
      // SR latch / edge-sampled SR
      if (a === 1 && b === 0) {
        q = 1;
        note = "S=1, R=0 -> Set";
      } else if (a === 0 && b === 1) {
        q = 0;
        note = "S=0, R=1 -> Reset";
      } else if (a === 1 && b === 1) {
        note = "S=1, R=1 -> Invalid";
      } else {
        note = "S=0, R=0 -> Hold";
      }
    }

    cycles.push({
      cycle: i + 1,
      a,
      b,
      q,
      qBar: q ? 0 : 1,
      invalid: mode === "sr" && a === 1 && b === 1,
      note,
    });
  }

  return { mode, cycles };
}
