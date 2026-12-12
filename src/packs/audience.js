// Who a pack is for. Pure functions, so onboarding and library filters work in browser & server.

/** How well a pack's audience fits what the learner said they study (higher is better, 0 means no match). */
export function audienceFit(audience, profile) {
  if (!audience || !profile) return 0;
  const levelMap = { college: "college", university: "college", school: "school", competitive: "competitive", independent: "independent", other: "other" };
  const pLevel = levelMap[profile.studyLevel] ?? profile.studyLevel;
  const aLevel = levelMap[audience.level] ?? audience.level;
  if (aLevel !== pLevel) return 0;

  const norm = (v) => String(v ?? "").trim().toLowerCase();
  if (aLevel === "school") {
    let score = 1;
    if (audience.grade && profile.grade) score += audience.grade === profile.grade ? 2 : -1;
    if (audience.board && profile.board) score += norm(audience.board) === norm(profile.board) ? 1 : 0;
    return Math.max(score, 0);
  }
  let score = 1;
  const pCourse = profile.course || profile.programme;
  const aCourse = audience.course || audience.programme;
  if (aCourse && pCourse) score += norm(aCourse) === norm(pCourse) ? 1 : -1;
  if (audience.branch && profile.branch) score += norm(audience.branch) === norm(profile.branch) ? 1 : -1;
  if (audience.year && profile.year) score += audience.year === profile.year ? 1 : 0;
  if (audience.university && profile.university) score += norm(audience.university) === norm(profile.university) ? 1 : 0;
  if (audience.semester && profile.semester) score += norm(audience.semester) === norm(profile.semester) ? 1 : 0;
  return Math.max(score, 0);
}

/** Who a pack is for, in a few words: "CBSE · Class 10" or "B.Tech · CSE · Year 2". */
export function audienceLabel(audience) {
  if (!audience) return "";
  const parts =
    audience.level === "school"
      ? [audience.board, audience.grade && `Class ${audience.grade}`]
      : [
          audience.university,
          audience.course || audience.programme,
          audience.branch,
          audience.year && `Year ${audience.year}`,
          audience.semester && `Sem ${audience.semester}`,
        ];
  return parts.filter(Boolean).join(" · ");
}
