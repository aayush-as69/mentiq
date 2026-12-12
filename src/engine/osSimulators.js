/**
 * Pure deterministic OS schedulers (FCFS, SJF, SRTF, Round Robin) and page replacement simulators (FIFO, LRU, Optimal).
 */

export function simulateCpuScheduling(processesInput, policy = "fcfs", quantum = 2) {
  const clean = (processesInput ?? [])
    .map((p, i) => ({
      pid: String(p.pid || `P${i + 1}`),
      at: Math.max(0, Math.floor(Number(p.at) || 0)),
      bt: Math.max(1, Math.floor(Number(p.bt) || 1)),
    }))
    .slice(0, 12);

  if (!clean.length) return { gantt: [], rows: [], avgTat: 0, avgWt: 0, avgRt: 0 };

  const q = Math.max(1, Math.floor(Number(quantum) || 2));
  const rem = Object.fromEntries(clean.map((p) => [p.pid, p.bt]));
  const firstRun = {};
  const completion = {};
  const gantt = [];
  const mode = String(policy || "fcfs").toLowerCase();

  let t = Math.min(...clean.map((p) => p.at));
  let doneCount = 0;

  const pushSlice = (pid, start, end) => {
    const prev = gantt[gantt.length - 1];
    if (prev && prev.pid === pid && prev.end === start) prev.end = end;
    else gantt.push({ pid, start, end });
  };

  if (mode === "rr") {
    const sorted = [...clean].sort((a, b) => a.at - b.at || a.pid.localeCompare(b.pid));
    const queue = [];
    const inQ = new Set();
    const enqueueArrivals = (time) => {
      for (const p of sorted) {
        if (p.at <= time && rem[p.pid] > 0 && !inQ.has(p.pid)) {
          queue.push(p.pid);
          inQ.add(p.pid);
        }
      }
    };
    enqueueArrivals(t);

    let safety = 0;
    while (doneCount < clean.length && safety++ < 2000) {
      if (!queue.length) {
        const nextArrival = sorted.find((p) => rem[p.pid] > 0 && !inQ.has(p.pid));
        if (!nextArrival) break;
        t = nextArrival.at;
        enqueueArrivals(t);
        continue;
      }
      const pid = queue.shift();
      if (firstRun[pid] === undefined) firstRun[pid] = t;
      const runLen = Math.min(q, rem[pid]);
      const start = t;
      t += runLen;
      rem[pid] -= runLen;
      pushSlice(pid, start, t);
      enqueueArrivals(t);
      if (rem[pid] > 0) {
        queue.push(pid);
      } else {
        inQ.delete(pid);
        completion[pid] = t;
        doneCount += 1;
      }
    }
  } else if (mode === "srtf") {
    let safety = 0;
    while (doneCount < clean.length && safety++ < 2000) {
      const ready = clean.filter((p) => p.at <= t && rem[p.pid] > 0).sort((a, b) => rem[a.pid] - rem[b.pid] || a.at - b.at);
      if (!ready.length) {
        t += 1;
        continue;
      }
      const cur = ready[0];
      if (firstRun[cur.pid] === undefined) firstRun[cur.pid] = t;
      pushSlice(cur.pid, t, t + 1);
      t += 1;
      rem[cur.pid] -= 1;
      if (rem[cur.pid] === 0) {
        completion[cur.pid] = t;
        doneCount += 1;
      }
    }
  } else {
    // Non-preemptive FCFS or SJF
    let safety = 0;
    while (doneCount < clean.length && safety++ < 200) {
      const ready = clean.filter((p) => p.at <= t && rem[p.pid] > 0);
      if (!ready.length) {
        const nextAt = Math.min(...clean.filter((p) => rem[p.pid] > 0).map((p) => p.at));
        t = nextAt;
        continue;
      }
      ready.sort((a, b) => (mode === "sjf" ? a.bt - b.bt || a.at - b.at : a.at - b.at || a.pid.localeCompare(b.pid)));
      const cur = ready[0];
      firstRun[cur.pid] = t;
      const start = t;
      t += cur.bt;
      rem[cur.pid] = 0;
      completion[cur.pid] = t;
      doneCount += 1;
      pushSlice(cur.pid, start, t);
    }
  }

  const rows = clean.map((p) => {
    const ct = completion[p.pid] ?? p.at;
    const tat = ct - p.at;
    const wt = tat - p.bt;
    const rt = (firstRun[p.pid] ?? p.at) - p.at;
    return { ...p, ct, tat, wt, rt };
  });

  const avg = (key) => Math.round((rows.reduce((s, r) => s + r[key], 0) / rows.length) * 100) / 100;
  return {
    gantt,
    rows,
    avgTat: avg("tat"),
    avgWt: avg("wt"),
    avgRt: avg("rt"),
  };
}

export function simulatePageReplacement(referenceInput, frameCount = 3, policy = "fifo") {
  const refs = Array.isArray(referenceInput)
    ? referenceInput.map((x) => Number(x)).filter((x) => Number.isFinite(x))
    : String(referenceInput ?? "")
        .split(/[\s,;]+/)
        .map((s) => Number(s.trim()))
        .filter((x) => Number.isFinite(x));

  const cap = Math.max(1, Math.min(8, Math.floor(Number(frameCount) || 3)));
  const mode = String(policy || "fifo").toLowerCase();
  const frames = [];
  const fifoOrder = [];
  const lastUsed = new Map();
  const steps = [];
  let totalFaults = 0;
  let totalHits = 0;

  refs.slice(0, 40).forEach((page, idx) => {
    const hit = frames.includes(page);
    let evicted = null;
    if (hit) {
      totalHits += 1;
    } else {
      totalFaults += 1;
      if (frames.length < cap) {
        frames.push(page);
        fifoOrder.push(page);
      } else {
        let victimIdx = 0;
        if (mode === "lru") {
          let oldestUse = Infinity;
          frames.forEach((f, fIdx) => {
            const u = lastUsed.get(f) ?? -1;
            if (u < oldestUse) {
              oldestUse = u;
              victimIdx = fIdx;
            }
          });
        } else if (mode === "opt" || mode === "optimal") {
          let farthest = -1;
          frames.forEach((f, fIdx) => {
            const nextUse = refs.slice(idx + 1).indexOf(f);
            const dist = nextUse === -1 ? Infinity : nextUse;
            if (dist > farthest) {
              farthest = dist;
              victimIdx = fIdx;
            }
          });
        } else {
          const oldestPage = fifoOrder.shift();
          victimIdx = frames.indexOf(oldestPage);
          if (victimIdx < 0) victimIdx = 0;
        }
        evicted = frames[victimIdx];
        frames[victimIdx] = page;
        fifoOrder.push(page);
      }
    }
    lastUsed.set(page, idx);
    steps.push({
      step: idx + 1,
      page,
      hit,
      evicted,
      frames: [...frames],
    });
  });

  return {
    steps,
    totalFaults,
    totalHits,
    hitRate: steps.length ? Math.round((totalHits / steps.length) * 1000) / 10 : 0,
  };
}
