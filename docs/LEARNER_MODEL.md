# mentiq — Learner Model, Grading & Revision Mathematics

mentiq's intelligence layer is deterministic, inspectable, and completely free of black-box heuristics. Every mastery change, weakness diagnosis, and spaced-repetition interval traces back to concrete recorded evidence in PostgreSQL (`question_attempts`, `reasoning_attempts`, `mastery_records`, `flashcard_reviews`, `review_schedules`).

---

## 1. Epistemic Boundaries

mentiq explicitly separates four independent metrics so students are never misled:
- **Mastery (`[0.03, 0.98]`):** Difficulty-adjusted performance estimate from verified question attempts.
- **Confidence / Evidence Strength (`[0, 1]`):** Tracked from total attempts, self-reported confidence, and attempt consistency (`0` attempts = unassessed, never shown as failed).
- **Assessment Coverage:** Percentage of curriculum concepts that have direct verified attempts.
- **Retention / Retrievability (`[0, 1]`):** FSRS-4.5 forgetting-curve estimate predicting memory recall decay over elapsed days.

**Important:** Opening pack notes, viewing personal documents, or logging Focus Mode minutes *never* artificially inflates concept mastery.

---

## 2. Deterministic Mastery Engine (`src/engine/mastery.js`)

### Expected Success Logistic Curve
For a concept with current mastery $M \in [0.03, 0.98]$ and question difficulty $d \in \{1, 2, 3, 4\}$ with baseline difficulty offsets $[0.20, 0.45, 0.65, 0.85]$:

$$E(M, d) = \frac{1}{1 + e^{-6(M - \text{offset}_d)}}$$

### Elo-Style Mastery Update (`updateMastery()`)
Learning rate decays smoothly as evidence accumulates:

$$\alpha_n = \max\left(0.14,\ \frac{0.42}{\sqrt{1 + 0.6n}}\right)$$

Outcome score incorporates hint credit (`[1.0, 0.8, 0.55, 0.3, 0.0]` for `0..4` hints), reasoning soundness checks (`flawedReasoning` caps outcome at `0.5`), slow-time adjustment (`> 2.5 * expectedSeconds` multiplies outcome by `0.9`), and mistake attribution on wrong answers (`calculation_error: 0.4`, `careless_error: 0.45`, misconception/other: `0.0`).

$$\Delta M = \text{clamp}\big(1.4 \cdot \alpha_n \cdot (\text{outcome} - E(M, d)), -0.20, +0.20\big)$$

Clean correct solves cannot reduce mastery ($\Delta M \ge 0$), and using 4 hints grants zero mastery gain.

### Concept States (`statusFor()`, Concept Atlas)
- `not_started` / **Not assessed:** `attempts === 0` (displayed neutrally in the Atlas, never marked as weak/failed)
- `insufficient_evidence`: `1–2` attempts when confidence is low
- `weak` / **Developing (< 0.50)** or **Needs revision** (declining trend / overdue retention)
- `learning` / **Developing (`0.50–0.79`)**
- `mastered` / **Strong (`>= 0.80`)**

---

## 3. Question Grading (`src/engine/grading.js`)

| Question Type | Deterministic Rule |
|---|---|
| `mcq`, `assertion_reasoning`, `application`, `conceptual` | Normalized option ID or answer text match |
| `multiple_select` | Order-independent canonical token set equality (comma/pipe/space-separated) |
| `true_false` | Boolean alias normalization (`t`/`true`/`yes`/`1` vs `f`/`false`/`no`/`0`) |
| `numerical` | Parsed numeric value (supporting leading values + units) within `Math.max(tol, 1e-6)` |
| `fill_blank` | Case/whitespace-normalized comparison against pipe-delimited (`|`) acceptable blanks |
| `matching` | Canonical key-value pair map comparison (`A:1,B:2` or `A->1|B->2`) |
| `ordering` | Normalized comma/arrow sequence equality |
| `code_tracing`, `algorithm_analysis` | Exact normalized output / complexity notation match (`O(...)`) or optional keyword groups |
| `short_answer` | Required keyword groups (each group OR'd with negation guards) OR structured `rubric` self-assessment when subjective |

---

## 4. Misconception Detection & Mistake Notebook

- **Trigger Sources (`src/engine/reasoning.js`, `src/services/mistakes.js`):** Wrong-option distractor maps (`dm`), wrong numeric paths (`wp`), keyword regex `triggers` evaluated on reasoning text, and rubric/low-accuracy diagnostics.
- **Categories:** `conceptual_misunderstanding`, `calculation_error`, `missing_prerequisite`, `incorrect_procedure`, `incomplete_answer`, `careless_error`.
- **Resolution Rule:** Mistakes are automatically logged on incorrect or flawed-reasoning attempts and stay unresolved until a verified subsequent correct reassessment on that question/concept succeeds. Viewing explanations does not mark mistakes resolved.

---

## 5. Adaptive Selection (`src/engine/selector.js`)

Practice question selection ranks candidates across the active subject using:
- Active mode filters (`adaptive`, `weak`, `mistake`, `exam_style`, `challenge`, `quick`) and unit/difficulty filters.
- Concept readiness derived from prerequisite mastery in the curriculum DAG.
- Due spaced-repetition reviews and declining mastery trends.
- Recent exposure cooldowns so the same question is not immediately repeated.
- Active exam exclusion (`question_attempts` / open `exam_attempts` safeguard prevents serving questions from a currently open timed exam during practice).

---

## 6. Revision Studio — FSRS-4.5 Scheduler (`src/engine/fsrs.js`)

Flashcards, formulas, definitions, diagrams, viva prompts, and promoted mistakes use an independent deterministic FSRS-4.5 memory model (`W[0..18]` baseline weights):

$$R(t, S) = \left(1 + \frac{19}{81} \cdot \frac{t}{S}\right)^{-0.5}$$

- **Recall Ratings:** `1` (**Again**, same-day re-queue + lapse counter), `2` (**Hard**, stability penalty `W[15]`), `3` (**Good**), `4` (**Easy**, stability bonus `W[16]`).
- **Workload Control:** Respects per-user `dailyNewLimit` and `dailyReviewLimit` in `settings.json`, forecasts upcoming 7-day due counts, supports postponing cards, and exports decks in Anki-compatible TSV (`#front\tback\thint\tconcept\ttype`).
