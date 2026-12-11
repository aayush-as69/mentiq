/** Seconds of slack after the timer ends, for a submit that was already on its way. */
export const EXAM_GRACE_MS = 30_000;

/** The moment after which an exam attempt accepts no new answers: start + duration + grace. */
export function examDeadline(startedAt, durationMinutes) {
  return new Date(startedAt).getTime() + durationMinutes * 60_000 + EXAM_GRACE_MS;
}
