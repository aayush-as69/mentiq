import { getSyllabus } from "@/services/syllabus";

/** Installed subjects with their topics, for the subject and topic pickers in My notes. */
export async function subjectsWithTopics() {
  const syllabus = await getSyllabus();
  return syllabus.subjects.map((s) => ({
    id: s.id,
    name: s.name,
    concepts: syllabus.concepts.filter((c) => c.subjectId === s.id).map((c) => ({ slug: c.slug, name: c.name })),
  }));
}

export function formatBytes(n) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
