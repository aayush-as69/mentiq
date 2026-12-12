"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

const MODULES = [
  { id: "array", label: "Array", group: "Linear" },
  { id: "linked-list", label: "Linked List", group: "Linear" },
  { id: "stack", label: "Stack", group: "Linear" },
  { id: "queue", label: "Circular Queue", group: "Linear" },
  { id: "bst", label: "Binary Search Tree", group: "Trees" },
  { id: "traversals", label: "Tree Traversals", group: "Trees" },
  { id: "heap", label: "Min-Heap", group: "Trees" },
  { id: "graph", label: "Graph BFS / DFS", group: "Graphs" },
  { id: "sorting", label: "Sorting", group: "Algorithms" },
  { id: "searching", label: "Searching", group: "Algorithms" },
  { id: "hashing", label: "Hash Table", group: "Hashing" },
];

const COMPLEXITY_TABLE = [
  ["Dynamic Array Access / Append", "O(1)", "O(1) amort.", "O(n) insert mid", "O(1) extra"],
  ["Singly Linked List Search / Head Insert", "O(n)", "O(1) at head", "O(1) given node", "O(1) extra"],
  ["Stack / Queue Push, Pop, Enqueue", "O(1)", "O(1)", "O(1)", "O(n) container"],
  ["Binary Search (Sorted Array)", "O(log n)", "—", "—", "O(1) iterative"],
  ["Binary Search Tree (Balanced / Unbalanced)", "O(log n) / O(n)", "O(log n) / O(n)", "O(log n) / O(n)", "O(h) stack"],
  ["Binary Heap Peek / Push & Extract", "O(1) max/min", "O(log n)", "O(log n)", "O(1) in-place"],
  ["BFS / DFS on Graph (V vertices, E edges)", "O(V + E)", "—", "—", "O(V)"],
  ["Merge Sort / Quick Sort (Avg)", "—", "O(n log n)", "—", "O(n) / O(log n)"],
  ["Hash Table (Avg / Worst)", "O(1) / O(n)", "O(1) / O(n)", "O(1) / O(n)", "O(n)"],
];

// Deterministic step builders returning [{ title, state, highlight: [], extra }]

function buildSortingSteps(algo, inputArr) {
  const a = [...inputArr];
  const steps = [{ array: [...a], active: [], sorted: [], message: `Initial array: [${a.join(", ")}]` }];

  if (algo === "bubble") {
    for (let i = 0; i < a.length; i += 1) {
      let swapped = false;
      for (let j = 0; j < a.length - 1 - i; j += 1) {
        steps.push({ array: [...a], active: [j, j + 1], sorted: a.map((_, k) => (k >= a.length - i ? k : -1)).filter((x) => x >= 0), message: `Compare a[${j}]=${a[j]} and a[${j + 1}]=${a[j + 1]}` });
        if (a[j] > a[j + 1]) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]];
          swapped = true;
          steps.push({ array: [...a], active: [j, j + 1], sorted: a.map((_, k) => (k >= a.length - i ? k : -1)).filter((x) => x >= 0), message: `Swap ${a[j + 1]} ↔ ${a[j]}` });
        }
      }
      if (!swapped) break;
    }
    steps.push({ array: [...a], active: [], sorted: a.map((_, k) => k), message: "Sorted cleanly." });
  } else if (algo === "insertion") {
    for (let i = 1; i < a.length; i += 1) {
      const key = a[i];
      let j = i - 1;
      steps.push({ array: [...a], active: [i], sorted: Array.from({ length: i }, (_, k) => k), message: `Select key=${key} at index ${i}` });
      while (j >= 0 && a[j] > key) {
        a[j + 1] = a[j];
        steps.push({ array: [...a], active: [j, j + 1], sorted: [], message: `Shift a[${j}]=${a[j]} right to index ${j + 1}` });
        j -= 1;
      }
      a[j + 1] = key;
      steps.push({ array: [...a], active: [j + 1], sorted: Array.from({ length: i + 1 }, (_, k) => k), message: `Place key=${key} at index ${j + 1}` });
    }
    steps.push({ array: [...a], active: [], sorted: a.map((_, k) => k), message: "Insertion sort complete." });
  } else {
    // Quick sort Lomuto
    function qsort(lo, hi) {
      if (lo >= hi) return;
      const pivot = a[hi];
      let i = lo;
      steps.push({ array: [...a], active: [hi], sorted: [], message: `Partition [${lo}..${hi}] using pivot=${pivot}` });
      for (let j = lo; j < hi; j += 1) {
        steps.push({ array: [...a], active: [j, hi], sorted: [], message: `Compare a[${j}]=${a[j]} <= pivot (${pivot})` });
        if (a[j] <= pivot) {
          [a[i], a[j]] = [a[j], a[i]];
          steps.push({ array: [...a], active: [i, j], sorted: [], message: `Swap a[${i}] and a[${j}]` });
          i += 1;
        }
      }
      [a[i], a[hi]] = [a[hi], a[i]];
      steps.push({ array: [...a], active: [i], sorted: [i], message: `Pivot ${pivot} locked at index ${i}` });
      qsort(lo, i - 1);
      qsort(i + 1, hi);
    }
    qsort(0, a.length - 1);
    steps.push({ array: [...a], active: [], sorted: a.map((_, k) => k), message: "Quicksort complete." });
  }
  return steps;
}

function buildSearchSteps(algo, sortedArr, target) {
  const steps = [{ array: [...sortedArr], low: 0, high: sortedArr.length - 1, mid: null, found: -1, message: `Search for ${target}` }];
  if (algo === "linear") {
    for (let i = 0; i < sortedArr.length; i += 1) {
      steps.push({ array: [...sortedArr], low: 0, high: sortedArr.length - 1, mid: i, found: sortedArr[i] === target ? i : -1, message: `Inspect index ${i}: ${sortedArr[i]}` });
      if (sortedArr[i] === target) return steps;
    }
    steps.push({ array: [...sortedArr], low: 0, high: sortedArr.length - 1, mid: null, found: -1, message: `${target} not present.` });
    return steps;
  }
  let lo = 0;
  let hi = sortedArr.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    steps.push({ array: [...sortedArr], low: lo, high: hi, mid, found: sortedArr[mid] === target ? mid : -1, message: `lo=${lo}, hi=${hi} → check mid=${mid} (${sortedArr[mid]})` });
    if (sortedArr[mid] === target) return steps;
    if (sortedArr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  steps.push({ array: [...sortedArr], low: lo, high: hi, mid: null, found: -1, message: `Search range empty: ${target} not found.` });
  return steps;
}

// Fixed small tree for BST search/insert & traversals (node indices 0..6 balanced shape with coordinates)
const TREE_NODES = [
  { key: 50, x: 220, y: 36, left: 1, right: 2 },
  { key: 30, x: 120, y: 112, left: 3, right: 4 },
  { key: 70, x: 320, y: 112, left: 5, right: 6 },
  { key: 20, x: 70, y: 192, left: null, right: null },
  { key: 40, x: 170, y: 192, left: null, right: null },
  { key: 60, x: 270, y: 192, left: null, right: null },
  { key: 80, x: 370, y: 192, left: null, right: null },
];

function buildTraversalSteps(order) {
  const visited = [];
  const steps = [{ current: null, visited: [], message: `Ready to trace ${order} traversal` }];
  const push = (idx, msg) => steps.push({ current: idx, visited: [...visited], message: msg });

  function dfs(idx) {
    if (idx === null) return;
    const node = TREE_NODES[idx];
    if (order === "preorder") {
      visited.push(node.key);
      push(idx, `Visit root ${node.key} before subtrees`);
    }
    dfs(node.left);
    if (order === "inorder") {
      visited.push(node.key);
      push(idx, `Visit ${node.key} between left and right (sorted!)`);
    }
    dfs(node.right);
    if (order === "postorder") {
      visited.push(node.key);
      push(idx, `Visit ${node.key} after both subtrees finish`);
    }
  }

  if (order === "levelorder") {
    const q = [0];
    while (q.length) {
      const idx = q.shift();
      const node = TREE_NODES[idx];
      visited.push(node.key);
      push(idx, `Dequeue & visit ${node.key}; enqueue children`);
      if (node.left !== null) q.push(node.left);
      if (node.right !== null) q.push(node.right);
    }
  } else {
    dfs(0);
  }
  steps.push({ current: null, visited: [...visited], message: `Final order: ${visited.join(" → ")}` });
  return steps;
}

const GRAPH_NODES = [
  { id: "A", x: 70, y: 95 },
  { id: "B", x: 175, y: 40 },
  { id: "C", x: 175, y: 155 },
  { id: "D", x: 295, y: 40 },
  { id: "E", x: 295, y: 155 },
  { id: "F", x: 400, y: 95 },
];
const GRAPH_ADJ = {
  A: ["B", "C"],
  B: ["A", "D", "E"],
  C: ["A", "E"],
  D: ["B", "F"],
  E: ["B", "C", "F"],
  F: ["D", "E"],
};

function buildGraphSteps(algo) {
  const visited = [];
  const seen = new Set(["A"]);
  const container = ["A"];
  const steps = [{ current: null, frontier: ["A"], visited: [], message: `Start ${algo.toUpperCase()} from vertex A` }];

  while (container.length) {
    const u = algo === "bfs" ? container.shift() : container.pop();
    if (!visited.includes(u)) visited.push(u);
    steps.push({ current: u, frontier: [...container], visited: [...visited], message: `Pop/Dequeue ${u}; inspect neighbors [${GRAPH_ADJ[u].join(", ")}]` });
    const neighbors = algo === "dfs" ? [...GRAPH_ADJ[u]].reverse() : GRAPH_ADJ[u];
    for (const v of neighbors) {
      if (!seen.has(v)) {
        seen.add(v);
        container.push(v);
      }
    }
    steps.push({ current: u, frontier: [...container], visited: [...visited], message: `Frontier ${algo === "bfs" ? "Queue" : "Stack"}: [${container.join(", ")}]` });
  }
  steps.push({ current: null, frontier: [], visited: [...visited], message: `Traversal complete: ${visited.join(" → ")}` });
  return steps;
}

export function DsaVisualizers({ initialModule = "array" }) {
  const validInitial = MODULES.some((m) => m.id === initialModule) ? initialModule : "array";
  const [active, setActive] = useState(validInitial);

  // Interactive structure states
  const [arr, setArr] = useState([14, 27, 8, 42, 19]);
  const [arrVal, setArrVal] = useState("33");
  const [arrIdx, setArrIdx] = useState("2");
  const [arrLog, setArrLog] = useState("Initial contiguous block of 5 integers.");

  const [listItems, setListItems] = useState([10, 25, 40]);
  const [listVal, setListVal] = useState("55");
  const [listLog, setListLog] = useState("HEAD → [10] → [25] → [40] → NULL");

  const [stack, setStack] = useState([12, 34]);
  const [stackVal, setStackVal] = useState("99");
  const [stackLog, setStackLog] = useState("Top points to index 1 (value 34).");

  // Circular queue capacity 6
  const [cq, setCq] = useState({ slots: [10, 20, null, null, null, null], front: 0, rear: 2, count: 2 });
  const [cqVal, setCqVal] = useState("30");
  const [cqLog, setCqLog] = useState("rear = (front + count) mod 6 tracks next free slot.");

  // BST Search trace state
  const [bstTarget, setBstTarget] = useState("40");
  const [heapArr, setHeapArr] = useState([10, 20, 15, 40, 30, 25]);
  const [heapVal, setHeapVal] = useState("5");
  const [heapLog, setHeapLog] = useState("Min-heap invariant: parent <= children.");

  // Hash table (size 7, linear probing)
  const [hashTable, setHashTable] = useState([7, null, null, 10, null, 19, null]);
  const [hashInput, setHashInput] = useState("24");
  const [hashLog, setHashLog] = useState("h(k) = k mod 7 with linear probing.");

  // Step-player state for algorithmic views (Sorting, Searching, Traversals, Graph, BST Search)
  const [sortAlgo, setSortAlgo] = useState("bubble");
  const [searchAlgo, setSearchAlgo] = useState("binary");
  const [searchTarget, setSearchTarget] = useState("29");
  const [treeOrder, setTreeOrder] = useState("inorder");
  const [graphAlgo, setGraphAlgo] = useState("bfs");

  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(700);

  const steps = useMemo(() => {
    if (active === "sorting") return buildSortingSteps(sortAlgo, [38, 12, 47, 5, 29, 18]);
    if (active === "searching") return buildSearchSteps(searchAlgo, [4, 9, 15, 22, 29, 36, 48, 61], Number(searchTarget) || 29);
    if (active === "traversals") return buildTraversalSteps(treeOrder);
    if (active === "graph") return buildGraphSteps(graphAlgo);
    if (active === "bst") {
      const t = Number(bstTarget) || 40;
      const trace = [{ current: null, visited: [], message: `Search BST for key=${t}` }];
      let idx = 0;
      const path = [];
      while (idx !== null) {
        const node = TREE_NODES[idx];
        path.push(node.key);
        if (node.key === t) {
          trace.push({ current: idx, visited: [...path], message: `Compare ${t} === ${node.key}: FOUND!` });
          break;
        }
        trace.push({
          current: idx,
          visited: [...path],
          message: `At ${node.key}: ${t} ${t < node.key ? "<" : ">"} ${node.key}, branch ${t < node.key ? "LEFT" : "RIGHT"}`,
        });
        idx = t < node.key ? node.left : node.right;
      }
      if (idx === null) trace.push({ current: null, visited: [...path], message: `Reached NULL — ${t} is not in BST.` });
      return trace;
    }
    return [];
  }, [active, sortAlgo, searchAlgo, searchTarget, treeOrder, graphAlgo, bstTarget]);

  const safeStepIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const currentStep = steps[safeStepIdx] ?? null;

  useEffect(() => {
    if (!playing || steps.length <= 1) return undefined;
    const t = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => clearInterval(t);
  }, [playing, speedMs, steps.length]);

  const switchModule = (id) => {
    setActive(id);
    setPlaying(false);
    setStepIdx(0);
  };

  return (
    <div className="space-y-6">
      {/* Module Switcher */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3" role="tablist">
        {MODULES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active === m.id}
            onClick={() => switchModule(m.id)}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
              active === m.id
                ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Step Controls for trace-based modules */}
      {steps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" variant="secondary" onClick={() => setPlaying((p) => !p)} className="py-1 text-xs">
              {playing ? "Pause" : "Play"}
            </Button>
            <Button type="button" variant="ghost" disabled={safeStepIdx <= 0} onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }} className="py-1 text-xs">
              ← Step back
            </Button>
            <Button type="button" variant="ghost" disabled={safeStepIdx >= steps.length - 1} onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(steps.length - 1, i + 1)); }} className="py-1 text-xs">
              Step forward →
            </Button>
            <Button type="button" variant="ghost" onClick={() => { setPlaying(false); setStepIdx(0); }} className="py-1 text-xs">
              Reset
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <span className="tabular-nums text-[var(--text-muted)]">
              Step {safeStepIdx + 1} / {steps.length}
            </span>
            <select
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
              aria-label="Playback speed"
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs"
            >
              <option value={1200}>0.5× speed</option>
              <option value={700}>1× speed</option>
              <option value={300}>2× speed</option>
            </select>
          </div>
        </div>
      )}

      {/* Active Visualizer Canvas */}
      <Card className="space-y-4">
        {active === "array" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Contiguous Array Operations</h2>
              <Badge tone="sage">Random access O(1) · Mid insert/delete O(n)</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              {arr.map((v, i) => (
                <div key={`${v}-${i}`} className="flex w-16 flex-col items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] py-2">
                  <span className="font-mono text-base font-bold text-[var(--text-primary)]">{v}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">idx {i}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input value={arrVal} onChange={(e) => setArrVal(e.target.value)} className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Value" />
              <input value={arrIdx} onChange={(e) => setArrIdx(e.target.value)} className="w-14 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Index" />
              <Button type="button" onClick={() => {
                const idx = Math.max(0, Math.min(arr.length, Number(arrIdx) || 0));
                const v = Number(arrVal) || 0;
                const next = [...arr];
                next.splice(idx, 0, v);
                setArr(next);
                setArrLog(`Inserted ${v} at index ${idx}; shifted ${arr.length - idx} element(s) right.`);
              }} className="py-1 text-xs">Insert at idx</Button>
              <Button type="button" variant="secondary" onClick={() => {
                const idx = Math.max(0, Math.min(arr.length - 1, Number(arrIdx) || 0));
                if (!arr.length) return;
                const removed = arr[idx];
                setArr(arr.filter((_, k) => k !== idx));
                setArrLog(`Deleted ${removed} at index ${idx}; shifted ${arr.length - 1 - idx} element(s) left.`);
              }} className="py-1 text-xs">Delete at idx</Button>
              <Button type="button" variant="ghost" onClick={() => { setArr([...arr].reverse()); setArrLog("Reversed array in-place in O(n) time, O(1) space."); }} className="py-1 text-xs">Reverse</Button>
            </div>
            <p className="font-mono text-xs text-[var(--text-secondary)]">{arrLog}</p>
          </>
        )}

        {active === "linked-list" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Singly Linked List</h2>
              <Badge tone="sage">Head O(1) · Search O(n)</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest">HEAD</Badge>
              <span>→</span>
              {listItems.map((val, i) => (
                <div key={`${val}-${i}`} className="flex items-center gap-2">
                  <span className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 font-mono text-sm font-bold">{val} | •</span>
                  <span>→</span>
                </div>
              ))}
              <Badge>NULL</Badge>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input value={listVal} onChange={(e) => setListVal(e.target.value)} className="w-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Node value" />
              <Button type="button" onClick={() => { const v = Number(listVal) || 0; setListItems((l) => [v, ...l]); setListLog(`Prepend ${v} at HEAD in O(1).`); }} className="py-1 text-xs">Prepend head</Button>
              <Button type="button" variant="secondary" onClick={() => { const v = Number(listVal) || 0; setListItems((l) => [...l, v]); setListLog(`Append ${v} at tail (O(n) without tail ptr, O(1) with tail).`); }} className="py-1 text-xs">Append tail</Button>
              <Button type="button" variant="ghost" onClick={() => { const v = Number(listVal); setListItems((l) => l.filter((x) => x !== v)); setListLog(`Unlinked matching nodes with value ${v}.`); }} className="py-1 text-xs">Delete value</Button>
            </div>
            <p className="font-mono text-xs text-[var(--text-secondary)]">{listLog}</p>
          </>
        )}

        {active === "stack" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Stack (LIFO)</h2>
              <Badge tone="sage">Push / Pop / Peek O(1)</Badge>
            </div>
            <div className="flex flex-col-reverse gap-1.5 max-w-xs">
              {stack.length === 0 ? <p className="text-xs text-[var(--text-muted)]">[Empty stack — underflow on pop]</p> : stack.map((v, i) => (
                <div key={`${v}-${i}`} className={cn("flex justify-between rounded-lg border px-4 py-2 font-mono text-sm", i === stack.length - 1 ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-bold" : "border-[var(--border-subtle)] bg-[var(--bg-paper)]")}>
                  <span>{v}</span>
                  <span className="text-xs text-[var(--text-muted)]">{i === stack.length - 1 ? "← TOP" : `idx ${i}`}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input value={stackVal} onChange={(e) => setStackVal(e.target.value)} className="w-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Stack item" />
              <Button type="button" onClick={() => { const v = Number(stackVal) || 0; setStack((s) => [...s, v]); setStackLog(`Pushed ${v} onto top.`); }} className="py-1 text-xs">Push</Button>
              <Button type="button" variant="secondary" onClick={() => {
                if (!stack.length) { setStackLog("Stack Underflow!"); return; }
                const popped = stack[stack.length - 1];
                setStack((s) => s.slice(0, -1));
                setStackLog(`Popped ${popped} from top.`);
              }} className="py-1 text-xs">Pop</Button>
            </div>
            <p className="font-mono text-xs text-[var(--text-secondary)]">{stackLog}</p>
          </>
        )}

        {active === "queue" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Circular Queue (Capacity 6)</h2>
              <Badge tone="sage">Enqueue / Dequeue O(1) via mod N</Badge>
            </div>
            <div className="grid grid-cols-6 gap-2 max-w-xl">
              {cq.slots.map((v, i) => (
                <div key={i} className={cn("rounded-lg border p-2.5 text-center font-mono text-sm", v !== null ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-bold" : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-muted)]")}>
                  <div>{v ?? "—"}</div>
                  <div className="mt-1 text-[10px] font-normal">[{i}] {cq.front === i ? "F" : ""}{cq.rear === i ? "R" : ""}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input value={cqVal} onChange={(e) => setCqVal(e.target.value)} className="w-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Queue item" />
              <Button type="button" onClick={() => {
                if (cq.count >= 6) { setCqLog("Queue Full (overflow avoided)."); return; }
                const v = Number(cqVal) || 0;
                const slots = [...cq.slots];
                slots[cq.rear] = v;
                const nextRear = (cq.rear + 1) % 6;
                setCq({ ...cq, slots, rear: nextRear, count: cq.count + 1 });
                setCqLog(`Enqueued ${v} at [${cq.rear}], rear wrapped to ${nextRear}.`);
              }} className="py-1 text-xs">Enqueue</Button>
              <Button type="button" variant="secondary" onClick={() => {
                if (cq.count === 0) { setCqLog("Queue Empty!"); return; }
                const removed = cq.slots[cq.front];
                const slots = [...cq.slots];
                slots[cq.front] = null;
                const nextFront = (cq.front + 1) % 6;
                setCq({ ...cq, slots, front: nextFront, count: cq.count - 1 });
                setCqLog(`Dequeued ${removed} from [${cq.front}], front wrapped to ${nextFront}.`);
              }} className="py-1 text-xs">Dequeue</Button>
            </div>
            <p className="font-mono text-xs text-[var(--text-secondary)]">{cqLog}</p>
          </>
        )}

        {(active === "bst" || active === "traversals") && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">
                {active === "bst" ? "Binary Search Tree (Search Trace)" : "Binary Tree Traversals"}
              </h2>
              {active === "bst" ? (
                <div className="flex items-center gap-2 text-xs">
                  <span>Target:</span>
                  <input value={bstTarget} onChange={(e) => { setBstTarget(e.target.value); setStepIdx(0); }} className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" />
                </div>
              ) : (
                <select value={treeOrder} onChange={(e) => { setTreeOrder(e.target.value); setPlaying(false); setStepIdx(0); }} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs">
                  <option value="preorder">Preorder (Root-Left-Right)</option>
                  <option value="inorder">Inorder (Left-Root-Right)</option>
                  <option value="postorder">Postorder (Left-Right-Root)</option>
                  <option value="levelorder">Level-order (BFS Queue)</option>
                </select>
              )}
            </div>
            <svg viewBox="0 0 440 235" className="w-full max-w-lg rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)]">
              {TREE_NODES.map((n, idx) => (
                <g key={n.key}>
                  {n.left !== null && <line x1={n.x} y1={n.y} x2={TREE_NODES[n.left].x} y2={TREE_NODES[n.left].y} stroke="var(--border-strong)" strokeWidth="2" />}
                  {n.right !== null && <line x1={n.x} y1={n.y} x2={TREE_NODES[n.right].x} y2={TREE_NODES[n.right].y} stroke="var(--border-strong)" strokeWidth="2" />}
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r="20"
                    fill={currentStep?.current === idx ? "var(--accent-ochre)" : currentStep?.visited?.includes(n.key) ? "var(--accent-forest)" : "var(--bg-surface)"}
                    stroke="var(--border-strong)"
                    strokeWidth="2"
                  />
                  <text
                    x={n.x}
                    y={n.y + 5}
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="bold"
                    fill={currentStep?.current === idx || currentStep?.visited?.includes(n.key) ? "#ffffff" : "var(--text-primary)"}
                  >
                    {n.key}
                  </text>
                </g>
              ))}
            </svg>
            <p className="font-mono text-xs text-[var(--text-primary)]">{currentStep?.message}</p>
          </>
        )}

        {active === "heap" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Binary Min-Heap</h2>
              <Badge tone="sage">Insert / Extract-Min O(log n) · Peek O(1)</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              {heapArr.map((v, i) => (
                <div key={`${v}-${i}`} className={cn("flex w-16 flex-col items-center rounded-lg border py-2", i === 0 ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)]" : "border-[var(--border-subtle)] bg-[var(--bg-paper)]")}>
                  <span className="font-mono text-base font-bold">{v}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">i={i}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input value={heapVal} onChange={(e) => setHeapVal(e.target.value)} className="w-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Heap key" />
              <Button type="button" onClick={() => {
                const next = [...heapArr, Number(heapVal) || 0];
                let i = next.length - 1;
                let swaps = 0;
                while (i > 0) {
                  const p = Math.floor((i - 1) / 2);
                  if (next[p] <= next[i]) break;
                  [next[p], next[i]] = [next[i], next[p]];
                  i = p;
                  swaps += 1;
                }
                setHeapArr(next);
                setHeapLog(`Inserted ${heapVal}; bubbled up with ${swaps} swap(s).`);
              }} className="py-1 text-xs">Insert + Heapify Up</Button>
              <Button type="button" variant="secondary" onClick={() => {
                if (!heapArr.length) return;
                const min = heapArr[0];
                const next = [...heapArr];
                const last = next.pop();
                if (next.length) {
                  next[0] = last;
                  let i = 0;
                  while (true) {
                    const l = 2 * i + 1;
                    const r = 2 * i + 2;
                    let s = i;
                    if (l < next.length && next[l] < next[s]) s = l;
                    if (r < next.length && next[r] < next[s]) s = r;
                    if (s === i) break;
                    [next[i], next[s]] = [next[s], next[i]];
                    i = s;
                  }
                }
                setHeapArr(next);
                setHeapLog(`Extracted min ${min}; restored heap order via sift-down.`);
              }} className="py-1 text-xs">Extract Min</Button>
            </div>
            <p className="font-mono text-xs text-[var(--text-secondary)]">{heapLog}</p>
          </>
        )}

        {active === "graph" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Graph Traversal ({graphAlgo.toUpperCase()})</h2>
              <select value={graphAlgo} onChange={(e) => { setGraphAlgo(e.target.value); setPlaying(false); setStepIdx(0); }} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs">
                <option value="bfs">Breadth-First Search (Queue)</option>
                <option value="dfs">Depth-First Search (Stack)</option>
              </select>
            </div>
            <svg viewBox="0 0 470 200" className="w-full max-w-lg rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)]">
              {GRAPH_NODES.flatMap((u) =>
                GRAPH_ADJ[u.id]
                  .filter((vid) => u.id < vid)
                  .map((vid) => {
                    const v = GRAPH_NODES.find((n) => n.id === vid);
                    return <line key={`${u.id}-${v.id}`} x1={u.x} y1={u.y} x2={v.x} y2={v.y} stroke="var(--border-strong)" strokeWidth="2" />;
                  }),
              )}
              {GRAPH_NODES.map((n) => {
                const isCur = currentStep?.current === n.id;
                const isVis = currentStep?.visited?.includes(n.id);
                return (
                  <g key={n.id}>
                    <circle cx={n.x} cy={n.y} r="18" fill={isCur ? "var(--accent-ochre)" : isVis ? "var(--accent-forest)" : "var(--bg-surface)"} stroke="var(--border-strong)" strokeWidth="2" />
                    <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize="13" fontWeight="bold" fill={isCur || isVis ? "#fff" : "var(--text-primary)"}>{n.id}</text>
                  </g>
                );
              })}
            </svg>
            <p className="font-mono text-xs text-[var(--text-primary)]">{currentStep?.message}</p>
          </>
        )}

        {active === "sorting" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Sorting Visualizer</h2>
              <select value={sortAlgo} onChange={(e) => { setSortAlgo(e.target.value); setPlaying(false); setStepIdx(0); }} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs">
                <option value="bubble">Bubble Sort — O(n²)</option>
                <option value="insertion">Insertion Sort — O(n²) / O(n) best</option>
                <option value="quick">Quicksort (Lomuto) — O(n log n) avg</option>
              </select>
            </div>
            <div className="flex h-44 items-end gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
              {(currentStep?.array ?? []).map((val, idx) => {
                const isAct = currentStep?.active?.includes(idx);
                const isDone = currentStep?.sorted?.includes(idx);
                return (
                  <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      style={{ height: `${Math.max(16, (val / 50) * 120)}px` }}
                      className={cn("w-full max-w-[44px] rounded-t transition-all", isAct ? "bg-[var(--accent-ochre)]" : isDone ? "bg-[var(--accent-forest)]" : "bg-[var(--accent-sage)]")}
                    />
                    <span className="font-mono text-xs font-semibold">{val}</span>
                  </div>
                );
              })}
            </div>
            <p className="font-mono text-xs text-[var(--text-primary)]">{currentStep?.message}</p>
          </>
        )}

        {active === "searching" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Linear vs Binary Search</h2>
              <div className="flex gap-2 text-xs">
                <input value={searchTarget} onChange={(e) => { setSearchTarget(e.target.value); setStepIdx(0); }} className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Search target" />
                <select value={searchAlgo} onChange={(e) => { setSearchAlgo(e.target.value); setStepIdx(0); }} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1">
                  <option value="binary">Binary Search — O(log n)</option>
                  <option value="linear">Linear Search — O(n)</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(currentStep?.array ?? []).map((v, idx) => {
                const outOfBounds = searchAlgo === "binary" && (idx < (currentStep?.low ?? 0) || idx > (currentStep?.high ?? 99));
                const isFound = currentStep?.found === idx;
                const isMid = currentStep?.mid === idx;
                return (
                  <div key={idx} className={cn("flex w-14 flex-col items-center rounded-lg border py-2 font-mono text-sm", isFound ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-white" : isMid ? "border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)]" : outOfBounds ? "opacity-35 border-[var(--border-subtle)]" : "border-[var(--border-subtle)] bg-[var(--bg-paper)]")}>
                    <span>{v}</span>
                    <span className="text-[10px] opacity-75">[{idx}]</span>
                  </div>
                );
              })}
            </div>
            <p className="font-mono text-xs text-[var(--text-primary)]">{currentStep?.message}</p>
          </>
        )}

        {active === "hashing" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold">Hash Table (Linear Probing mod 7)</h2>
              <Badge tone="sage">Avg Lookup O(1) · Load α = n/m</Badge>
            </div>
            <div className="grid grid-cols-7 gap-2 max-w-2xl">
              {hashTable.map((v, idx) => (
                <div key={idx} className={cn("rounded-lg border p-2.5 text-center font-mono text-sm", v !== null ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-bold" : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-muted)]")}>
                  <div>{v ?? "∅"}</div>
                  <div className="text-[10px] font-normal">slot {idx}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <input value={hashInput} onChange={(e) => setHashInput(e.target.value)} className="w-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1" aria-label="Hash key" />
              <Button type="button" onClick={() => {
                const k = Number(hashInput);
                if (!Number.isFinite(k)) return;
                const next = [...hashTable];
                const h = ((k % 7) + 7) % 7;
                let probe = 0;
                while (probe < 7 && next[(h + probe) % 7] !== null && next[(h + probe) % 7] !== k) probe += 1;
                if (probe >= 7) { setHashLog("Hash table full — rehash needed!"); return; }
                const slot = (h + probe) % 7;
                next[slot] = k;
                setHashTable(next);
                setHashLog(`h(${k})=${h}${probe > 0 ? ` collided ${probe}x → probed slot ${slot}` : ` → stored in slot ${slot}`}.`);
              }} className="py-1 text-xs">Insert key</Button>
              <Button type="button" variant="secondary" onClick={() => { setHashTable([null, null, null, null, null, null, null]); setHashLog("Cleared all 7 buckets."); }} className="py-1 text-xs">Clear table</Button>
            </div>
            <p className="font-mono text-xs text-[var(--text-secondary)]">{hashLog}</p>
          </>
        )}
      </Card>

      {/* Complexity Comparison Reference */}
      <Card className="p-0 overflow-hidden">
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
          <h3 className="font-serif text-base font-semibold text-[var(--text-primary)]">Asymptotic Complexity Reference</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5">Structure / Algorithm</th>
                <th className="px-4 py-2.5">Search / Lookup</th>
                <th className="px-4 py-2.5">Insert / Update</th>
                <th className="px-4 py-2.5">Delete</th>
                <th className="px-4 py-2.5">Space</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
              {COMPLEXITY_TABLE.map(([name, s, ins, del, sp]) => (
                <tr key={name} className="hover:bg-[var(--bg-subtle)]">
                  <td className="px-4 py-2 font-sans font-medium text-[var(--text-primary)]">{name}</td>
                  <td className="px-4 py-2">{s}</td>
                  <td className="px-4 py-2">{ins}</td>
                  <td className="px-4 py-2">{del}</td>
                  <td className="px-4 py-2">{sp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
