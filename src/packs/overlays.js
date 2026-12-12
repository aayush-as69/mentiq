/**
 * Curriculum composition overlay engine.
 * Lets a core reusable subject pack adapt to institution-specific units, exam blueprints,
 * marks distributions, required/optional concept flags, and local resources without duplicating the core pack.
 */

export const PRESET_OVERLAYS = [
  {
    id: "generic-btech-ds",
    name: "Generic B.Tech Engineering Profile",
    university: "Generic Technical University",
    curriculum: "Generic B.Tech CSE Curriculum",
    exam: { durationMinutes: 60, questionCount: 25, negativeMarking: 0, partialMarking: true },
    notes: "Balanced 5-unit foundational computer science progression.",
  },
  {
    id: "custom-university-template",
    name: "Custom University Semester Profile",
    university: "Custom University",
    curriculum: "Custom Institution Syllabus",
    exam: { durationMinutes: 90, questionCount: 30, negativeMarking: 0.25, partialMarking: true },
    notes: "Template for adapting unit order, marks weights, and optional electives to your syllabus.",
  },
];

export function validateOverlay(pack, overlay) {
  const errors = [];
  if (!overlay || typeof overlay !== "object") {
    return { valid: false, errors: ["Overlay must be a JSON object."] };
  }
  if (!overlay.id || !/^[a-z0-9-]+$/.test(overlay.id)) {
    errors.push("Overlay id must be lowercase alphanumeric + hyphens.");
  }
  const conceptSlugs = new Set((pack.concepts ?? []).map((c) => c.slug));
  for (const slug of overlay.optionalConcepts ?? []) {
    if (!conceptSlugs.has(slug)) errors.push(`Optional concept "${slug}" not found in base pack.`);
  }
  for (const slug of overlay.requiredConcepts ?? []) {
    if (!conceptSlugs.has(slug)) errors.push(`Required concept "${slug}" not found in base pack.`);
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Applies a curriculum overlay deterministically onto a validated pack clone cleanly.
 * Reorganises unit labels/weightages, attaches institution metadata, updates exam blueprint,
 * and appends institutional notes/resources while preserving base provenance.
 */
export function applyCurriculumOverlay(basePack, overlay) {
  const next = structuredClone(basePack);
  const check = validateOverlay(next, overlay);
  if (!check.valid) {
    throw new Error(`Invalid overlay: ${check.errors.join("; ")}`);
  }

  if (overlay.university) {
    next.audience = { ...(next.audience ?? {}), university: overlay.university };
  }
  if (overlay.curriculum) {
    next.subject = { ...(next.subject ?? {}), curriculum: overlay.curriculum };
  }

  if (Array.isArray(overlay.unitOverrides)) {
    const bySlug = Object.fromEntries(overlay.unitOverrides.map((u) => [u.slug, u]));
    next.chapters = (next.chapters ?? []).map((ch) => {
      const ov = bySlug[ch.slug];
      if (!ov) return ch;
      return {
        ...ch,
        name: ov.name || ch.name,
        description: ov.description || ch.description,
        examWeightage: ov.examWeightage ?? ch.examWeightage,
        estimatedMinutes: ov.estimatedMinutes ?? ch.estimatedMinutes,
      };
    });
  }

  const optionalSet = new Set(overlay.optionalConcepts ?? []);
  if (optionalSet.size > 0) {
    next.concepts = (next.concepts ?? []).map((c) => ({
      ...c,
      topic: optionalSet.has(c.slug) ? `${c.topic || "General"} (Optional)` : c.topic,
    }));
  }

  if (overlay.exam && typeof overlay.exam === "object") {
    next.exam = { ...(next.exam ?? {}), ...overlay.exam };
  }

  if (Array.isArray(overlay.extraLinks) && overlay.extraLinks.length) {
    next.links = [...(next.links ?? []), ...overlay.extraLinks];
  }

  next.overlays = [...(next.overlays ?? []).filter((o) => o.id !== overlay.id), overlay];
  return next;
}
