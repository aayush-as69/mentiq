// Free Spaced Repetition Scheduler (FSRS-4.5 simplified deterministic implementation).
// Tracks recall memory separately from complex problem-solving mastery.

const DAY_MS = 86_400_000;

// Default FSRS-4.5 weights (MIT empirical baseline)
const W = [
  0.40255, 1.18385, 3.173, 15.69105,
  7.1949, 0.5345, 1.4604, 0.0046,
  1.54575, 0.1192, 1.01925, 1.9395,
  0.11, 0.29605, 2.2698, 0.2315,
  2.9898, 0.51655, 0.6621,
];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export const FSRS_RATINGS = {
  1: { value: 1, key: "again", label: "Again", hint: "Could not recall" },
  2: { value: 2, key: "hard", label: "Hard", hint: "Recalled with heavy effort" },
  3: { value: 3, key: "good", label: "Good", hint: "Recalled cleanly" },
  4: { value: 4, key: "easy", label: "Easy", hint: "Instant recall" },
};

/** FSRS forgetting curve: probability of recall after `elapsedDays` with `stability`. */
export function retrievability(elapsedDays, stability) {
  if (!stability || stability <= 0) return 0;
  const factor = 19 / 81;
  return Math.pow(1 + factor * (Math.max(0, elapsedDays) / stability), -0.5);
}

function initStability(rating) {
  return clamp(W[rating - 1], 0.1, 365);
}

function initDifficulty(rating) {
  return clamp(W[4] - Math.exp(W[5] * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(d, rating) {
  const delta = -W[6] * (rating - 3);
  const damped = d + delta * ((10 - d) / 9);
  const target = initDifficulty(4);
  return clamp(W[7] * target + (1 - W[7]) * damped, 1, 10);
}

function nextRecallStability(d, s, r, rating) {
  const hardPenalty = rating === 2 ? W[15] : 1;
  const easyBonus = rating === 4 ? W[16] : 1;
  const factor =
    Math.exp(W[8]) *
    (11 - d) *
    Math.pow(Math.max(0.1, s), -W[9]) *
    (Math.exp((1 - r) * W[10]) - 1) *
    hardPenalty *
    easyBonus +
    1;
  return clamp(s * factor, 0.1, 3650);
}

function nextForgetStability(d, s, r) {
  return clamp(
    W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]),
    0.1,
    Math.max(0.2, s),
  );
}

function nextInterval(stability, requestRetention = 0.9) {
  const raw = 9 * stability * (1 / clamp(requestRetention, 0.7, 0.97) - 1);
  return Math.max(1, Math.min(365, Math.round(raw)));
}

/**
 * Computes next FSRS state and due timestamp for a flashcard given rating 1..4.
 * Pure deterministic function — does not mutate inputs.
 */
export function scheduleCard(card, rating, now = new Date(), requestRetention = 0.9) {
  const r = clamp(Math.round(Number(rating) || 3), 1, 4);
  const currentState = card.fsrsState || "new";
  const lastAt = card.lastReviewedAt ? new Date(card.lastReviewedAt) : null;
  const elapsedDays = lastAt ? Math.max(0, (now.getTime() - lastAt.getTime()) / DAY_MS) : 0;

  let stability = Number(card.stability) || 0;
  let difficulty = Number(card.difficulty) || 5;
  let reps = (Number(card.reps) || 0) + 1;
  let lapses = Number(card.lapses) || 0;
  let fsrsState = currentState;
  let scheduledDays = 1;

  if (currentState === "new" || stability <= 0) {
    stability = initStability(r);
    difficulty = initDifficulty(r);
    if (r === 1) {
      fsrsState = "learning";
      lapses += 1;
      scheduledDays = 0; // Immediate / same-day re-queue
    } else if (r === 2) {
      fsrsState = "learning";
      scheduledDays = 1;
    } else if (r === 3) {
      fsrsState = "review";
      scheduledDays = Math.max(1, nextInterval(stability, requestRetention));
    } else {
      fsrsState = "review";
      scheduledDays = Math.max(3, nextInterval(stability, requestRetention));
    }
  } else {
    const recall = retrievability(elapsedDays, stability);
    difficulty = nextDifficulty(difficulty, r);
    if (r === 1) {
      fsrsState = "relearning";
      lapses += 1;
      stability = nextForgetStability(difficulty, stability, recall);
      scheduledDays = 0;
    } else {
      fsrsState = "review";
      stability = nextRecallStability(difficulty, stability, recall, r);
      scheduledDays = nextInterval(stability, requestRetention);
    }
  }

  const dueAt =
    scheduledDays === 0
      ? new Date(now.getTime() + 10 * 60 * 1000) // 10 minutes for immediate lapse review
      : new Date(now.getTime() + scheduledDays * DAY_MS);

  return {
    fsrsState,
    stability: Number(stability.toFixed(4)),
    difficulty: Number(difficulty.toFixed(4)),
    elapsedDays: Number(elapsedDays.toFixed(2)),
    scheduledDays,
    reps,
    lapses,
    lastReviewedAt: now,
    dueAt,
  };
}

/** Preview button labels ("10 min", "1d", "4d", etc.) for all 4 ratings before student chooses. */
export function previewRatings(card, now = new Date(), requestRetention = 0.9) {
  return [1, 2, 3, 4].map((rating) => {
    const next = scheduleCard(card, rating, now, requestRetention);
    const intervalText =
      next.scheduledDays === 0 ? "10 min" : next.scheduledDays === 1 ? "1 day" : `${next.scheduledDays} days`;
    return {
      ...FSRS_RATINGS[rating],
      scheduledDays: next.scheduledDays,
      intervalText,
    };
  });
}
