import {
  pgTable,
  serial,
  integer,
  text,
  varchar,
  boolean,
  timestamp,
  jsonb,
  doublePrecision,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at").notNull().defaultNow();

// ───────────── People ─────────────
// Mentiq runs on one computer for one person, so there are no accounts, passwords or sessions.
// `users` holds the local learner (isSample = false, exactly one row) plus the synthetic classmates
// of the sample class used by the class view (isSample = true).
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_single_local").on(t.isSample).where(sql`${t.isSample} = false`)],
);

export const classrooms = pgTable("classrooms", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  grade: integer("grade").notNull(),
  joinCode: varchar("join_code", { length: 24 }).notNull().unique(),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  teacherId: integer("teacher_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

// ───────────── Syllabus (Subject → Chapter → Concept → Subconcept → Question) ─────────────
export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  grade: integer("grade"),
  curriculum: varchar("curriculum", { length: 60 }).notNull(),
  description: text("description"),
  academicLevel: varchar("academic_level", { length: 32 }),
  universityOrBoard: varchar("university_or_board", { length: 120 }),
  programme: varchar("programme", { length: 80 }),
  branch: varchar("branch", { length: 80 }),
  semester: varchar("semester", { length: 40 }),
  reviewStatus: varchar("review_status", { length: 24 }).notNull().default("official"),
  provenance: jsonb("provenance").notNull().default({}),
});

export const chapters = pgTable("chapters", {
  id: serial("id").primaryKey(),
  subjectId: integer("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  position: integer("position").notNull().default(0),
  description: text("description"),
  examWeightage: doublePrecision("exam_weightage"),
  estimatedMinutes: integer("estimated_minutes").notNull().default(60),
  learningObjectives: jsonb("learning_objectives").notNull().default([]),
});

export const concepts = pgTable("concepts", {
  id: serial("id").primaryKey(),
  chapterId: integer("chapter_id").notNull().references(() => chapters.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  topic: varchar("topic", { length: 80 }),
  difficulty: integer("difficulty").notNull().default(2),
  position: integer("position").notNull().default(0),
  summary: text("summary").notNull(),
  keyIdeas: jsonb("key_ideas").notNull().default([]),
  formulas: jsonb("formulas").notNull().default([]),
  intuition: text("intuition"),
  subconcepts: jsonb("subconcepts").notNull().default([]),
  keywords: jsonb("keywords").notNull().default([]),
  estimatedMinutes: integer("estimated_minutes").notNull().default(30),
  learningObjectives: jsonb("learning_objectives").notNull().default([]),
  workedExamples: jsonb("worked_examples").notNull().default([]),
  codeExamples: jsonb("code_examples").notNull().default([]),
});

export const conceptDependencies = pgTable(
  "concept_dependencies",
  {
    id: serial("id").primaryKey(),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    relatedConceptId: integer("related_concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull().default("prerequisite"), // prerequisite | related
  },
  (t) => [
    uniqueIndex("concept_dep_unique").on(t.conceptId, t.relatedConceptId, t.kind),
    check("concept_dep_kind", sql`${t.kind} in ('prerequisite', 'related')`),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 40 }).notNull().unique(),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    subconcept: varchar("subconcept", { length: 120 }),
    difficulty: integer("difficulty").notNull().default(2), // 1 easy … 4 advanced
    type: varchar("type", { length: 24 }).notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options"), // [{id, text}]
    correctAnswer: text("correct_answer").notNull(),
    tolerance: doublePrecision("tolerance"),
    unit: varchar("unit", { length: 24 }),
    keywords: jsonb("keywords"), // short-answer keyword groups
    explanation: text("explanation").notNull(),
    hints: jsonb("hints").notNull().default([]),
    prerequisiteSlugs: jsonb("prerequisite_slugs").notNull().default([]),
    misconceptionCodes: jsonb("misconception_codes").notNull().default([]),
    distractorMap: jsonb("distractor_map").notNull().default({}),
    wrongPatterns: jsonb("wrong_patterns").notNull().default([]),
    learningObjective: text("learning_objective").notNull(),
    estimatedSeconds: integer("estimated_seconds").notNull().default(60),
    requiresReasoning: boolean("requires_reasoning").notNull().default(false),
    isDiagnostic: boolean("is_diagnostic").notNull().default(false),
    validated: boolean("validated").notNull().default(true),
    source: varchar("source", { length: 24 }).notNull().default("curated"), // curated | ai_generated
    marks: doublePrecision("marks").notNull().default(1),
    negativeMarks: doublePrecision("negative_marks").notNull().default(0),
    rubric: jsonb("rubric"),
    metadata: jsonb("metadata").notNull().default({}),
    provenance: varchar("provenance", { length: 64 }),
    createdAt: createdAt(),
  },
  (t) => [
    index("questions_concept_idx").on(t.conceptId),
    check("questions_difficulty", sql`${t.difficulty} between 1 and 4`),
    check("questions_source", sql`${t.source} in ('curated', 'ai_generated')`),
  ],
);

export const misconceptions = pgTable("misconceptions", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  description: text("description").notNull(),
  triggerPatterns: jsonb("trigger_patterns").notNull().default([]),
  severity: integer("severity").notNull().default(2), // 1 low … 3 high
  baseConfidence: doublePrecision("base_confidence").notNull().default(0.85),
  correctModel: text("correct_model").notNull(),
  intervention: jsonb("intervention").notNull().default([]),
  relatedQuestionCodes: jsonb("related_question_codes").notNull().default([]),
});

// ───────────── Study packs ─────────────
export const installedPacks = pgTable(
  "installed_packs",
  {
    id: serial("id").primaryKey(),
    packId: varchar("pack_id", { length: 60 }).notNull().unique(),
    version: varchar("version", { length: 20 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    subjectId: integer("subject_id").notNull().unique().references(() => subjects.id, { onDelete: "cascade" }),
    audience: jsonb("audience").notNull().default({}),
    author: varchar("author", { length: 120 }).notNull(),
    licence: varchar("licence", { length: 60 }).notNull(),
    source: varchar("source", { length: 16 }).notNull().default("bundled"), // bundled | catalogue | file | studio
    format: integer("format").notNull().default(1),
    reviewStatus: varchar("review_status", { length: 24 }).notNull().default("official"), // official | reviewed | community | personal
    checksum: varchar("checksum", { length: 64 }),
    manifest: jsonb("manifest").notNull().default({}),
    previousVersion: varchar("previous_version", { length: 20 }),
    previousContent: jsonb("previous_content"),
    isActive: boolean("is_active").notNull().default(true),
    content: jsonb("content").notNull(),
    installedAt: timestamp("installed_at").notNull().defaultNow(),
  },
  (t) => [check("installed_packs_source", sql`${t.source} in ('bundled', 'catalogue', 'file', 'studio')`)],
);

export const packRetainedProgress = pgTable(
  "pack_retained_progress",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    packId: varchar("pack_id", { length: 60 }).notNull(),
    subjectSlug: varchar("subject_slug", { length: 60 }).notNull(),
    snapshot: jsonb("snapshot").notNull().default({}),
    retainedAt: timestamp("retained_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pack_retained_user_pack").on(t.userId, t.packId)],
);

/** Notes, formulas, diagrams, viva prompts and outside links from a pack. */
export const resources = pgTable(
  "resources",
  {
    id: serial("id").primaryKey(),
    subjectId: integer("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").references(() => concepts.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull(), // note | link | formula | diagram | viva
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    url: varchar("url", { length: 500 }),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    index("resources_subject").on(t.subjectId),
    check("resources_kind", sql`${t.kind} in ('note', 'link', 'formula', 'diagram', 'viva')`),
  ],
);

// ───────────── The learner's own knowledge workspace ─────────────
export const libraryItems = pgTable(
  "library_items",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 8 }).notNull(), // note | file | link
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    url: varchar("url", { length: 500 }),
    fileName: varchar("file_name", { length: 200 }),
    storedName: varchar("stored_name", { length: 160 }),
    mime: varchar("mime", { length: 120 }),
    size: integer("size"),
    contentHash: varchar("content_hash", { length: 64 }),
    extractedText: text("extracted_text"),
    ocrRequired: boolean("ocr_required").notNull().default(false),
    tags: jsonb("tags").notNull().default([]),
    collection: varchar("collection", { length: 80 }),
    isBookmarked: boolean("is_bookmarked").notNull().default(false),
    links: jsonb("links").notNull().default([]), // linked item IDs / titles
    readingPosition: jsonb("reading_position").notNull().default({}),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    conceptId: integer("concept_id").references(() => concepts.id, { onDelete: "set null" }),
    deletedAt: timestamp("deleted_at"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("library_user").on(t.userId, t.updatedAt),
    index("library_hash").on(t.userId, t.contentHash),
    check("library_kind", sql`${t.kind} in ('note', 'file', 'link')`),
  ],
);

export const noteVersions = pgTable(
  "note_versions",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id").notNull().references(() => libraryItems.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    createdAt: createdAt(),
  },
  (t) => [index("note_versions_item").on(t.itemId, t.createdAt)],
);

export const documentAnnotations = pgTable(
  "document_annotations",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id").notNull().references(() => libraryItems.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    page: integer("page").notNull().default(1),
    kind: varchar("kind", { length: 16 }).notNull().default("note"), // bookmark | highlight | note
    quote: text("quote"),
    note: text("note"),
    color: varchar("color", { length: 24 }).notNull().default("ochre"),
    linkedItemId: integer("linked_item_id").references(() => libraryItems.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("doc_annotations_item").on(t.itemId, t.page)],
);

// ───────────── Students ─────────────
export const studentProfiles = pgTable("student_profiles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  classroomId: integer("classroom_id").references(() => classrooms.id, { onDelete: "set null" }),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  studyLevel: varchar("study_level", { length: 24 }).notNull().default("school"),
  board: varchar("board", { length: 120 }),
  university: varchar("university", { length: 120 }),
  grade: integer("grade"),
  course: varchar("course", { length: 80 }),
  programme: varchar("programme", { length: 80 }),
  branch: varchar("branch", { length: 80 }),
  year: integer("year"),
  semester: varchar("semester", { length: 40 }),
  exam: varchar("exam", { length: 80 }),
  upcomingExams: jsonb("upcoming_exams").notNull().default([]),
  confidence: integer("confidence").notNull().default(3), // 1-5 self-rating
  goals: jsonb("goals").notNull().default([]),
  pace: varchar("pace", { length: 16 }).notNull().default("steady"),
  dailyMinutes: integer("daily_minutes").notNull().default(45),
  targetScore: integer("target_score"),
  weeklyGoal: integer("weekly_goal").notNull().default(30),
  skippedOnboarding: boolean("skipped_onboarding").notNull().default(false),
  onboardedAt: timestamp("onboarded_at"),
  createdAt: createdAt(),
});

/** Which subjects a learner studies; each has its own diagnostic. */
export const enrolments = pgTable(
  "enrolments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
    diagnosticCompletedAt: timestamp("diagnostic_completed_at"),
    addedAt: timestamp("added_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("enrolments_user_subject").on(t.userId, t.subjectId)],
);

/** Subject-isolated aggregate learner model. */
export const learnerModels = pgTable(
  "learner_models",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
    overallMastery: doublePrecision("overall_mastery").notNull().default(0),
    learningVelocity: doublePrecision("learning_velocity").notNull().default(0),
    difficultyProfile: jsonb("difficulty_profile").notNull().default({}),
    strengths: jsonb("strengths").notNull().default([]),
    needsImprovement: jsonb("needs_improvement").notNull().default([]),
    questionTypeStats: jsonb("question_type_stats").notNull().default({}),
    hintDependency: doublePrecision("hint_dependency").notNull().default(0),
    calibration: jsonb("calibration").notNull().default({}),
    currentFocusSlug: varchar("current_focus_slug", { length: 60 }),
    totalAttempts: integer("total_attempts").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("learner_models_user_subject").on(t.userId, t.subjectId)],
);

export const masteryRecords = pgTable(
  "mastery_records",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    mastery: doublePrecision("mastery").notNull().default(0.5),
    confidence: doublePrecision("confidence").notNull().default(0.5),
    accuracy: doublePrecision("accuracy").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    correct: integer("correct").notNull().default(0),
    avgTimeSeconds: doublePrecision("avg_time_seconds").notNull().default(0),
    difficultyHandled: integer("difficulty_handled").notNull().default(0),
    recentResults: jsonb("recent_results").notNull().default([]),
    trend: varchar("trend", { length: 16 }).notNull().default("new"),
    hintRate: doublePrecision("hint_rate").notNull().default(0),
    lastPracticedAt: timestamp("last_practiced_at"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("mastery_user_concept").on(t.userId, t.conceptId)],
);

export const masterySnapshots = pgTable(
  "mastery_snapshots",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    mastery: doublePrecision("mastery").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("snapshots_user_time").on(t.userId, t.createdAt)],
);

export const learningSessions = pgTable(
  "learning_sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull().default("practice"),
    mode: varchar("mode", { length: 24 }).notNull().default("adaptive"),
    focusConceptSlug: varchar("focus_concept_slug", { length: 60 }),
    questionsAnswered: integer("questions_answered").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    endedAt: timestamp("ended_at"),
  },
  (t) => [
    index("learning_sessions_user").on(t.userId),
    check("learning_sessions_kind", sql`${t.kind} in ('practice', 'diagnostic', 'exam')`),
  ],
);

export const questionAttempts = pgTable(
  "question_attempts",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    questionId: integer("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    sessionId: integer("session_id").references(() => learningSessions.id, { onDelete: "set null" }),
    context: varchar("context", { length: 16 }).notNull().default("practice"), // diagnostic | practice | exam
    answer: text("answer"),
    isCorrect: boolean("is_correct").notNull(),
    timeSeconds: integer("time_seconds").notNull().default(0),
    selfConfidence: doublePrecision("self_confidence"),
    hintsUsed: integer("hints_used").notNull().default(0),
    errorType: varchar("error_type", { length: 24 }).notNull().default("none"),
    difficulty: integer("difficulty").notNull().default(2),
    questionType: varchar("question_type", { length: 24 }).notNull().default("mcq"),
    masteryBefore: doublePrecision("mastery_before"),
    masteryAfter: doublePrecision("mastery_after"),
    createdAt: createdAt(),
  },
  (t) => [
    index("attempts_user_time").on(t.userId, t.createdAt),
    index("attempts_concept").on(t.conceptId),
    index("attempts_session").on(t.sessionId),
    check("attempts_context", sql`${t.context} in ('diagnostic', 'practice', 'exam')`),
  ],
);

export const reasoningAttempts = pgTable(
  "reasoning_attempts",
  {
    id: serial("id").primaryKey(),
    attemptId: integer("attempt_id").notNull().references(() => questionAttempts.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    reasoning: text("reasoning").notNull(),
    misconceptionId: integer("misconception_id").references(() => misconceptions.id, { onDelete: "set null" }),
    errorType: varchar("error_type", { length: 24 }).notNull().default("none"),
    confidence: doublePrecision("confidence").notNull().default(0),
    analysis: jsonb("analysis").notNull().default({}),
    provider: varchar("provider", { length: 24 }).notNull().default("rules"),
    createdAt: createdAt(),
  },
  (t) => [index("reasoning_user").on(t.userId)],
);

export const studentMisconceptions = pgTable(
  "student_misconceptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    misconceptionId: integer("misconception_id").notNull().references(() => misconceptions.id, { onDelete: "cascade" }),
    occurrences: integer("occurrences").notNull().default(1),
    correctAfter: integer("correct_after").notNull().default(0),
    status: varchar("status", { length: 16 }).notNull().default("active"), // active | improving | resolved
    lastConfidence: doublePrecision("last_confidence").notNull().default(0.8),
    firstDetectedAt: timestamp("first_detected_at").notNull().defaultNow(),
    lastDetectedAt: timestamp("last_detected_at").notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [
    uniqueIndex("student_misc_unique").on(t.userId, t.misconceptionId),
    check("student_misc_status", sql`${t.status} in ('active', 'improving', 'resolved')`),
  ],
);

// ───────────── Mistake Notebook ─────────────
export const mistakeEntries = pgTable(
  "mistake_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
    attemptId: integer("attempt_id").references(() => questionAttempts.id, { onDelete: "set null" }),
    questionId: integer("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    studentAnswer: text("student_answer"),
    expectedAnswer: text("expected_answer"),
    errorCategory: varchar("error_category", { length: 40 }).notNull().default("unclassified"),
    confidence: doublePrecision("confidence").notNull().default(0.6),
    reasoning: text("reasoning"),
    misconceptionId: integer("misconception_id").references(() => misconceptions.id, { onDelete: "set null" }),
    personalNote: text("personal_note"),
    isBookmarked: boolean("is_bookmarked").notNull().default(false),
    status: varchar("status", { length: 16 }).notNull().default("open"), // open | reassessing | resolved
    reattemptCount: integer("reattempt_count").notNull().default(0),
    lastReattemptedAt: timestamp("last_reattempted_at"),
    resolvedAt: timestamp("resolved_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("mistakes_user_subject").on(t.userId, t.subjectId, t.status),
    check("mistakes_status", sql`${t.status} in ('open', 'reassessing', 'resolved')`),
  ],
);

// ───────────── Revision Studio (FSRS Flashcards) ─────────────
export const flashcards = pgTable(
  "flashcards",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").references(() => concepts.id, { onDelete: "set null" }),
    sourceKind: varchar("source_kind", { length: 16 }).notNull().default("manual"), // pack | manual | note | mistake | ai_draft
    sourceId: varchar("source_id", { length: 80 }),
    cardType: varchar("card_type", { length: 24 }).notNull().default("basic"), // basic | definition | formula | diagram | conceptual | viva
    front: text("front").notNull(),
    back: text("back").notNull(),
    hint: text("hint"),
    tags: jsonb("tags").notNull().default([]),
    fsrsState: varchar("fsrs_state", { length: 16 }).notNull().default("new"), // new | learning | review | relearning
    stability: doublePrecision("stability").notNull().default(0),
    difficulty: doublePrecision("difficulty").notNull().default(5),
    elapsedDays: doublePrecision("elapsed_days").notNull().default(0),
    scheduledDays: doublePrecision("scheduled_days").notNull().default(0),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    dueAt: timestamp("due_at").notNull().defaultNow(),
    lastReviewedAt: timestamp("last_reviewed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("flashcards_due").on(t.userId, t.subjectId, t.dueAt)],
);

export const flashcardReviews = pgTable(
  "flashcard_reviews",
  {
    id: serial("id").primaryKey(),
    cardId: integer("card_id").notNull().references(() => flashcards.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(), // 1 Again, 2 Hard, 3 Good, 4 Easy
    stabilityBefore: doublePrecision("stability_before"),
    stabilityAfter: doublePrecision("stability_after"),
    intervalDays: doublePrecision("interval_days").notNull().default(0),
    reviewedAt: timestamp("reviewed_at").notNull().defaultNow(),
  },
  (t) => [index("flashcard_reviews_user").on(t.userId, t.reviewedAt)],
);

// ───────────── Planner & Focus ─────────────
export const studyPlans = pgTable(
  "study_plans",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
    planDate: varchar("plan_date", { length: 10 }).notNull(),
    items: jsonb("items").notNull().default([]),
    summary: text("summary"),
    generatedAt: timestamp("generated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("plan_user_subject_date").on(t.userId, t.subjectId, t.planDate)],
);

export const academicEvents = pgTable(
  "academic_events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    kind: varchar("kind", { length: 24 }).notNull().default("task"), // exam | assignment | class | task
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    dueAt: timestamp("due_at").notNull(),
    estimatedMinutes: integer("estimated_minutes").notNull().default(30),
    priority: integer("priority").notNull().default(2), // 1 low, 2 normal, 3 high
    recurrence: varchar("recurrence", { length: 32 }), // none | daily | weekly
    status: varchar("status", { length: 16 }).notNull().default("pending"), // pending | done | missed
    completedAt: timestamp("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("academic_events_user").on(t.userId, t.dueAt)],
);

export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    conceptId: integer("concept_id").references(() => concepts.id, { onDelete: "set null" }),
    goal: varchar("goal", { length: 200 }).notNull(),
    plannedMinutes: integer("planned_minutes").notNull().default(25),
    actualSeconds: integer("actual_seconds").notNull().default(0),
    notes: text("notes"),
    status: varchar("status", { length: 16 }).notNull().default("active"), // active | paused | completed
    startedAt: timestamp("started_at").notNull().defaultNow(),
    endedAt: timestamp("ended_at"),
  },
  (t) => [index("focus_sessions_user").on(t.userId, t.startedAt)],
);

export const reviewSchedules = pgTable(
  "review_schedules",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at").notNull(),
    intervalDays: doublePrecision("interval_days").notNull().default(1),
    ease: doublePrecision("ease").notNull().default(2.3),
    repetitions: integer("repetitions").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    lastReviewedAt: timestamp("last_reviewed_at"),
    lastResult: varchar("last_result", { length: 16 }),
  },
  (t) => [uniqueIndex("review_user_concept").on(t.userId, t.conceptId), index("review_due").on(t.userId, t.dueAt)],
);

// ───────────── Exams ─────────────
export const exams = pgTable("exams", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 160 }).notNull(),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 24 }).notNull().default("mock"), // mock | unit | sectional | custom
  durationMinutes: integer("duration_minutes").notNull().default(30),
  questionCount: integer("question_count").notNull().default(20),
  distribution: jsonb("distribution").notNull().default({}),
  blueprint: jsonb("blueprint").notNull().default({}),
  sections: jsonb("sections").notNull().default([]),
  negativeMarking: doublePrecision("negative_marking").notNull().default(0),
  partialMarking: boolean("partial_marking").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
});

export const examAttempts = pgTable(
  "exam_attempts",
  {
    id: serial("id").primaryKey(),
    examId: integer("exam_id").notNull().references(() => exams.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull().default("in_progress"), // in_progress | grading | submitted
    startedAt: timestamp("started_at").notNull().defaultNow(),
    submittedAt: timestamp("submitted_at"),
    questionIds: jsonb("question_ids").notNull().default([]),
    answers: jsonb("answers").notNull().default({}),
    marked: jsonb("marked").notNull().default([]),
    customConfig: jsonb("custom_config").notNull().default({}),
    timeSpentByQuestion: jsonb("time_spent_by_question").notNull().default({}),
    score: doublePrecision("score"),
    maxMarks: doublePrecision("max_marks"),
    marksObtained: doublePrecision("marks_obtained"),
    conceptBreakdown: jsonb("concept_breakdown"),
    unitBreakdown: jsonb("unit_breakdown"),
    difficultyBreakdown: jsonb("difficulty_breakdown"),
    mistakeAnalysis: jsonb("mistake_analysis"),
    recommendations: jsonb("recommendations"),
  },
  (t) => [
    index("exam_attempts_user_status").on(t.userId, t.status),
    index("exam_attempts_subject").on(t.userId, t.subjectId),
    check("exam_attempts_status", sql`${t.status} in ('in_progress', 'grading', 'submitted')`),
  ],
);

// ───────────── Studio & Teacher intelligence, badges, tutor ─────────────
export const studioPacks = pgTable(
  "studio_packs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    packId: varchar("pack_id", { length: 60 }).notNull(),
    version: varchar("version", { length: 20 }).notNull().default("0.1.0"),
    title: varchar("title", { length: 120 }).notNull(),
    sourcePackId: varchar("source_pack_id", { length: 60 }),
    content: jsonb("content").notNull(),
    validationReport: jsonb("validation_report").notNull().default({}),
    history: jsonb("history").notNull().default([]),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("studio_user_pack").on(t.userId, t.packId)],
);

export const teacherInsights = pgTable("teacher_insights", {
  id: serial("id").primaryKey(),
  classroomId: integer("classroom_id").notNull().references(() => classrooms.id, { onDelete: "cascade" }),
  conceptId: integer("concept_id").references(() => concepts.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 24 }).notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body").notNull(),
  studentCount: integer("student_count").notNull().default(0),
  severity: varchar("severity", { length: 12 }).notNull().default("medium"),
  aiGenerated: boolean("ai_generated").notNull().default(false),
  data: jsonb("data").notNull().default({}),
  createdAt: createdAt(),
});

export const userBadges = pgTable(
  "user_badges",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 40 }).notNull(),
    awardedAt: timestamp("awarded_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("badge_user_code").on(t.userId, t.code)],
);

export const tutorMessages = pgTable(
  "tutor_messages",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 12 }).notNull(),
    content: text("content").notNull(),
    citations: jsonb("citations").notNull().default([]),
    meta: jsonb("meta").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("tutor_user_time").on(t.userId, t.subjectId, t.createdAt)],
);
