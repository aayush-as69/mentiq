import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import Ajv from "ajv";
import addFormats from "ajv-formats";

export const APP_VERSION = "2.0.0";

function loadJsonSchema(fileName) {
  const cwdPath = path.join(/*turbopackIgnore: true*/ process.cwd(), "src", "packs", "schemas", fileName);
  if (existsSync(cwdPath)) return JSON.parse(readFileSync(cwdPath, "utf8"));
  return JSON.parse(readFileSync(new URL(`./schemas/${fileName}`, import.meta.url), "utf8"));
}

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validateV1 = ajv.compile(loadJsonSchema("pack.v1.schema.json"));
const validateV2 = ajv.compile(loadJsonSchema("pack.v2.schema.json"));

function compareSemver(a, b) {
  const pa = String(a || "0.0.0").split(".").map(Number);
  const pb = String(b || "0.0.0").split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function findDuplicates(values) {
  const seen = new Set();
  const dupes = new Set();
  for (const v of values) {
    if (seen.has(v)) dupes.add(v);
    else seen.add(v);
  }
  return [...dupes];
}

/**
 * Detects cycles in concept prerequisites using DFS.
 * Returns an array of readable cycle chains like "a -> b -> a".
 */
export function detectPrerequisiteCycles(concepts) {
  const adj = new Map(concepts.map((c) => [c.slug, c.prereq ?? []]));
  const state = new Map(); // 0/undef = unvisited, 1 = visiting, 2 = done
  const stack = [];
  const cycles = [];

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    for (const dep of adj.get(node) ?? []) {
      if (!adj.has(dep)) continue;
      if (state.get(dep) === 1) {
        const start = stack.indexOf(dep);
        cycles.push([...stack.slice(start), dep].join(" -> "));
      } else if (!state.get(dep)) {
        dfs(dep);
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const c of concepts) {
    if (!state.get(c.slug)) dfs(c.slug);
  }
  return cycles;
}

/**
 * Validates a normalized pack (JSON or extracted .mentiqpack) against JSON Schema (Ajv),
 * prerequisite DAG acyclicity, entity cross-references, grading rules, exam templates,
 * and optional archive asset existence.
 */
export function validatePackReport(pack, { manifest = null, availableAssets = null } = {}) {
  const errors = [];
  const warnings = [];
  const pushErr = (code, pathStr, message) => {
    if (errors.length < 50) errors.push({ code, path: pathStr, message });
  };
  const pushWarn = (code, pathStr, message) => {
    if (warnings.length < 30) warnings.push({ code, path: pathStr, message });
  };

  if (!pack || typeof pack !== "object") {
    pushErr("INVALID_ROOT", "", "Pack payload must be a JSON object.");
    return { valid: false, format: null, schemaVersion: null, errors, warnings, stats: null };
  }

  if (manifest) {
    const okManifest = validateV2(manifest);
    if (!okManifest) {
      for (const e of validateV2.errors ?? []) {
        pushErr("SCHEMA_V2", e.instancePath || "manifest", `${e.instancePath || "manifest"} ${e.message}`);
      }
    }
  }

  const format = pack.format ?? 1;
  if (format !== 1 && format !== 2) {
    pushErr("UNSUPPORTED_FORMAT", "format", `Unsupported pack format "${format}". Expected 1 or 2.`);
  }

  if (pack.minAppVersion && compareSemver(APP_VERSION, pack.minAppVersion) < 0) {
    pushErr(
      "INCOMPATIBLE_APP_VERSION",
      "minAppVersion",
      `Pack requires Mentiq v${pack.minAppVersion} or newer (running v${APP_VERSION}).`,
    );
  }

  // Validate canonical content against v1 schema (with format normalized to 1 for modular v2 packs).
  const canonical = format === 2 ? { ...pack, format: 1 } : pack;
  const okSchema = validateV1(canonical);
  if (!okSchema) {
    for (const e of validateV1.errors ?? []) {
      pushErr("SCHEMA_VALIDATION", e.instancePath || "pack", `${e.instancePath || "pack"} ${e.message}`);
    }
  }

  const chapters = Array.isArray(pack.chapters) ? pack.chapters : [];
  const concepts = Array.isArray(pack.concepts) ? pack.concepts : [];
  const questions = Array.isArray(pack.questions) ? pack.questions : [];
  const misconceptions = Array.isArray(pack.misconceptions) ? pack.misconceptions : [];
  const notes = Array.isArray(pack.notes) ? pack.notes : [];
  const links = Array.isArray(pack.links) ? pack.links : [];
  const flashcards = Array.isArray(pack.flashcards) ? pack.flashcards : [];

  const chapterSet = new Set(chapters.map((c) => c.slug));
  const conceptSet = new Set(concepts.map((c) => c.slug));
  const questionSet = new Set(questions.map((q) => q.code));
  const misconceptionSet = new Set(misconceptions.map((m) => m.code));

  for (const d of findDuplicates(chapters.map((c) => c.slug))) pushErr("DUPLICATE_ID", "chapters", `Chapter "${d}" appears twice.`);
  for (const d of findDuplicates(concepts.map((c) => c.slug))) pushErr("DUPLICATE_ID", "concepts", `Concept "${d}" appears twice.`);
  for (const d of findDuplicates(questions.map((q) => q.code))) pushErr("DUPLICATE_ID", "questions", `Question "${d}" appears twice.`);
  for (const d of findDuplicates(misconceptions.map((m) => m.code))) pushErr("DUPLICATE_ID", "misconceptions", `Misconception "${d}" appears twice.`);

  if (pack.subject?.slug && (chapterSet.has(pack.subject.slug) || conceptSet.has(pack.subject.slug))) {
    pushErr("ID_COLLISION", "subject.slug", "Subject slug collides with a chapter or concept slug.");
  }

  for (const c of concepts) {
    if (!chapterSet.has(c.chapter)) {
      pushErr("INVALID_REFERENCE", `concepts.${c.slug}.chapter`, `Concept "${c.slug}" refers to unknown chapter "${c.chapter}".`);
    }
    for (const p of c.prereq ?? []) {
      if (p === c.slug) pushErr("SELF_PREREQ", `concepts.${c.slug}.prereq`, `Concept "${c.slug}" cannot depend on itself.`);
      else if (!conceptSet.has(p)) pushErr("INVALID_REFERENCE", `concepts.${c.slug}.prereq`, `Concept "${c.slug}" has unknown prerequisite "${p}".`);
    }
    for (const r of c.related ?? []) {
      if (!conceptSet.has(r)) pushErr("INVALID_REFERENCE", `concepts.${c.slug}.related`, `Concept "${c.slug}" links to unknown related concept "${r}".`);
    }
  }

  for (const cycle of detectPrerequisiteCycles(concepts)) {
    pushErr("CYCLIC_PREREQUISITE", "concepts", `Cyclic prerequisite relationship detected: ${cycle}.`);
  }

  for (const q of questions) {
    if (!conceptSet.has(q.concept)) {
      pushErr("INVALID_REFERENCE", `questions.${q.code}.concept`, `Question "${q.code}" refers to unknown concept "${q.concept}".`);
    }
    if (!q.explanation || !String(q.explanation).trim()) {
      pushErr("MISSING_SOLUTION", `questions.${q.code}.explanation`, `Question "${q.code}" is missing a worked solution / explanation.`);
    }
    for (const m of [...(q.mis ?? []), ...Object.values(q.dm ?? {}), ...(q.wp ?? []).map((w) => w.m).filter(Boolean)]) {
      if (!misconceptionSet.has(m)) {
        pushErr("INVALID_REFERENCE", `questions.${q.code}`, `Question "${q.code}" refers to unknown misconception "${m}".`);
      }
    }

    if (q.options) {
      const ids = q.options.map((o) => o.id);
      if (findDuplicates(ids).length) {
        pushErr("INVALID_GRADING", `questions.${q.code}.options`, `Question "${q.code}" repeats an option letter.`);
      }
      if (q.type === "multiple_select") {
        let arr;
        try {
          arr = q.answer.startsWith("[") ? JSON.parse(q.answer) : q.answer.split(",").map((x) => x.trim());
        } catch {
          arr = [];
        }
        if (!Array.isArray(arr) || !arr.length || !arr.every((id) => ids.includes(String(id).toUpperCase()))) {
          pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Multiple-select question "${q.code}" must list valid option IDs in answer.`);
        }
      } else if (!ids.includes(q.answer)) {
        pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Question "${q.code}" has answer "${q.answer}", which is not among its options.`);
      }
      for (const optId of Object.keys(q.dm ?? {})) {
        if (!ids.includes(optId)) {
          pushErr("INVALID_GRADING", `questions.${q.code}.dm`, `Question "${q.code}" maps unknown distractor option "${optId}".`);
        }
      }
    } else if (q.type === "matching") {
      try {
        const obj = JSON.parse(q.answer);
        if (!obj || typeof obj !== "object" || Array.isArray(obj) || !Object.keys(obj).length) {
          pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Matching question "${q.code}" requires a JSON object mapping.`);
        }
      } catch {
        pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Matching question "${q.code}" answer must be valid JSON.`);
      }
    } else if (q.type === "ordering") {
      try {
        const arr = q.answer.startsWith("[") ? JSON.parse(q.answer) : q.answer.split(",");
        if (!Array.isArray(arr) || arr.length < 2) {
          pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Ordering question "${q.code}" requires at least 2 items.`);
        }
      } catch {
        pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Ordering question "${q.code}" answer must be a valid array or comma-separated list.`);
      }
    } else if (q.type === "numerical" && !Number.isFinite(Number(q.answer))) {
      pushErr("INVALID_GRADING", `questions.${q.code}.answer`, `Numerical question "${q.code}" must have a finite numeric answer.`);
    }
  }

  for (const m of misconceptions) {
    if (!conceptSet.has(m.concept)) {
      pushErr("INVALID_REFERENCE", `misconceptions.${m.code}`, `Misconception "${m.code}" refers to unknown concept "${m.concept}".`);
    }
    for (const r of m.related ?? []) {
      if (!questionSet.has(r)) pushErr("INVALID_REFERENCE", `misconceptions.${m.code}`, `Misconception "${m.code}" refers to unknown question "${r}".`);
    }
    for (const pattern of m.triggers ?? []) {
      try {
        new RegExp(pattern, "i");
      } catch {
        pushErr("INVALID_REGEX", `misconceptions.${m.code}.triggers`, `Invalid regular expression "${pattern}".`);
      }
    }
  }

  for (const item of [...notes, ...links, ...flashcards]) {
    if (item.concept && !conceptSet.has(item.concept)) {
      pushErr("INVALID_REFERENCE", "resources", `"${item.title || item.front}" refers to unknown concept "${item.concept}".`);
    }
  }

  if (pack.exam) {
    if (pack.exam.questionCount > questions.length) {
      pushErr("INVALID_EXAM", "exam.questionCount", `Mock exam requests ${pack.exam.questionCount} questions, but pack only contains ${questions.length}.`);
    }
    const distSum = Object.values(pack.exam.distribution ?? {}).reduce((a, b) => a + Number(b || 0), 0);
    if (Object.keys(pack.exam.distribution ?? {}).length && Math.abs(distSum - 1) > 0.05) {
      pushWarn("EXAM_DIST_SUM", "exam.distribution", `Exam difficulty weights sum to ${distSum.toFixed(2)} instead of 1.00.`);
    }
  }

  if (availableAssets instanceof Set) {
    for (const assetRef of manifest?.assets ?? []) {
      if (!availableAssets.has(assetRef)) {
        pushErr("MISSING_ASSET", "assets", `Referenced asset "${assetRef}" is missing from archive.`);
      }
    }
  }

  if (!pack.licence) {
    pushErr("MISSING_METADATA", "licence", "Pack licence is required.");
  }

  if (!notes.length) {
    pushWarn("NO_NOTES", "notes", "Pack includes 0 study notes.");
  }

  return {
    valid: errors.length === 0,
    format,
    schemaVersion: pack.schemaVersion ?? `${format}.0.0`,
    errors,
    warnings,
    stats: {
      chapters: chapters.length,
      concepts: concepts.length,
      questions: questions.length,
      misconceptions: misconceptions.length,
      notes: notes.length,
      links: links.length,
      flashcards: flashcards.length,
    },
  };
}
