// Who a pack is for. Pure functions, so the sign-up form can use them in the browser too.

/** How well a pack's audience fits what the learner said they study (higher is better, 0 means no match). */
export function audienceFit(audience, profile) {
  if (!audience || !profile) return 0;
  if (audience.level !== profile.studyLevel) return 0;
  const norm = (v) => String(v ?? "").trim().toLowerCase();
  if (audience.level === "school") {
    let score = 1;
    if (audience.grade && profile.grade) score += audience.grade === profile.grade ? 2 : -1;
    if (audience.board && profile.board) score += norm(audience.board) === norm(profile.board) ? 1 : 0;
    return Math.max(score, 0);
  }
  let score = 1;
  if (audience.course && profile.course) score += norm(audience.course) === norm(profile.course) ? 1 : -1;
  if (audience.branch && profile.branch) score += norm(audience.branch) === norm(profile.branch) ? 1 : -1;
  if (audience.year && profile.year) score += audience.year === profile.year ? 1 : 0;
  return Math.max(score, 0);
}

/** Who a pack is for, in a few words: "CBSE · Class 10" or "B.Tech · CSE · Year 2". */
export function audienceLabel(audience) {
  if (!audience) return "";
  const parts = audience.level === "school"
    ? [audience.board, audience.grade && `Class ${audience.grade}`]
    : [audience.course, audience.branch, audience.year && `Year ${audience.year}`];
  return parts.filter(Boolean).join(" · ");
}
