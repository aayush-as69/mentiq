CREATE TABLE "academic_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"subject_id" integer,
	"kind" varchar(24) DEFAULT 'task' NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"due_at" timestamp NOT NULL,
	"estimated_minutes" integer DEFAULT 30 NOT NULL,
	"priority" integer DEFAULT 2 NOT NULL,
	"recurrence" varchar(32),
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_annotations" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"page" integer DEFAULT 1 NOT NULL,
	"kind" varchar(16) DEFAULT 'note' NOT NULL,
	"quote" text,
	"note" text,
	"color" varchar(24) DEFAULT 'ochre' NOT NULL,
	"linked_item_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flashcard_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"card_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"rating" integer NOT NULL,
	"stability_before" double precision,
	"stability_after" double precision,
	"interval_days" double precision DEFAULT 0 NOT NULL,
	"reviewed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flashcards" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"concept_id" integer,
	"source_kind" varchar(16) DEFAULT 'manual' NOT NULL,
	"source_id" varchar(80),
	"card_type" varchar(24) DEFAULT 'basic' NOT NULL,
	"front" text NOT NULL,
	"back" text NOT NULL,
	"hint" text,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fsrs_state" varchar(16) DEFAULT 'new' NOT NULL,
	"stability" double precision DEFAULT 0 NOT NULL,
	"difficulty" double precision DEFAULT 5 NOT NULL,
	"elapsed_days" double precision DEFAULT 0 NOT NULL,
	"scheduled_days" double precision DEFAULT 0 NOT NULL,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp DEFAULT now() NOT NULL,
	"last_reviewed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "focus_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"subject_id" integer,
	"concept_id" integer,
	"goal" varchar(200) NOT NULL,
	"planned_minutes" integer DEFAULT 25 NOT NULL,
	"actual_seconds" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"status" varchar(16) DEFAULT 'active' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"ended_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "mistake_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"attempt_id" integer,
	"question_id" integer NOT NULL,
	"concept_id" integer NOT NULL,
	"student_answer" text,
	"expected_answer" text,
	"error_category" varchar(40) DEFAULT 'unclassified' NOT NULL,
	"confidence" double precision DEFAULT 0.6 NOT NULL,
	"reasoning" text,
	"misconception_id" integer,
	"personal_note" text,
	"is_bookmarked" boolean DEFAULT false NOT NULL,
	"status" varchar(16) DEFAULT 'open' NOT NULL,
	"reattempt_count" integer DEFAULT 0 NOT NULL,
	"last_reattempted_at" timestamp,
	"resolved_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "mistakes_status" CHECK ("mistake_entries"."status" in ('open', 'reassessing', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "note_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pack_retained_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"pack_id" varchar(60) NOT NULL,
	"subject_slug" varchar(60) NOT NULL,
	"snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"retained_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_packs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"pack_id" varchar(60) NOT NULL,
	"version" varchar(20) DEFAULT '0.1.0' NOT NULL,
	"title" varchar(120) NOT NULL,
	"source_pack_id" varchar(60),
	"content" jsonb NOT NULL,
	"validation_report" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "learner_models" DROP CONSTRAINT "learner_models_user_id_unique";--> statement-breakpoint
ALTER TABLE "installed_packs" DROP CONSTRAINT "installed_packs_source";--> statement-breakpoint
ALTER TABLE "resources" DROP CONSTRAINT "resources_kind";--> statement-breakpoint
DROP INDEX "plan_user_date";--> statement-breakpoint
DROP INDEX "tutor_user_time";--> statement-breakpoint
ALTER TABLE "library_items" ALTER COLUMN "stored_name" SET DATA TYPE varchar(160);--> statement-breakpoint
ALTER TABLE "resources" ALTER COLUMN "kind" SET DATA TYPE varchar(16);--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "study_level" SET DATA TYPE varchar(24);--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "study_level" SET DEFAULT 'school';--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "board" SET DATA TYPE varchar(120);--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "course" SET DATA TYPE varchar(80);--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "branch" SET DATA TYPE varchar(80);--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN "exam_weightage" double precision;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN "estimated_minutes" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN "learning_objectives" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "concepts" ADD COLUMN "estimated_minutes" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "concepts" ADD COLUMN "learning_objectives" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "concepts" ADD COLUMN "worked_examples" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "concepts" ADD COLUMN "code_examples" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "subject_id" integer;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "custom_config" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "time_spent_by_question" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "max_marks" double precision;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "marks_obtained" double precision;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "unit_breakdown" jsonb;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "difficulty_breakdown" jsonb;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "kind" varchar(24) DEFAULT 'mock' NOT NULL;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "blueprint" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "sections" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "negative_marking" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "partial_marking" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "format" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "review_status" varchar(24) DEFAULT 'official' NOT NULL;--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "checksum" varchar(64);--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "manifest" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "previous_version" varchar(20);--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "previous_content" jsonb;--> statement-breakpoint
ALTER TABLE "installed_packs" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_models" ADD COLUMN "subject_id" integer;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD COLUMN "subject_id" integer;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD COLUMN "mode" varchar(24) DEFAULT 'adaptive' NOT NULL;--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "content_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "extracted_text" text;--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "ocr_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "collection" varchar(80);--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "is_bookmarked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "links" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "reading_position" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "marks" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "negative_marks" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "rubric" jsonb;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "provenance" varchar(64);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "university" varchar(120);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "programme" varchar(80);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "semester" varchar(40);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "upcoming_exams" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "skipped_onboarding" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "study_plans" ADD COLUMN "subject_id" integer;--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "academic_level" varchar(32);--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "university_or_board" varchar(120);--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "programme" varchar(80);--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "branch" varchar(80);--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "semester" varchar(40);--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "review_status" varchar(24) DEFAULT 'official' NOT NULL;--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tutor_messages" ADD COLUMN "subject_id" integer;--> statement-breakpoint
ALTER TABLE "tutor_messages" ADD COLUMN "citations" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "academic_events" ADD CONSTRAINT "academic_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_events" ADD CONSTRAINT "academic_events_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_annotations" ADD CONSTRAINT "document_annotations_item_id_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."library_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_annotations" ADD CONSTRAINT "document_annotations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_annotations" ADD CONSTRAINT "document_annotations_linked_item_id_library_items_id_fk" FOREIGN KEY ("linked_item_id") REFERENCES "public"."library_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcard_reviews" ADD CONSTRAINT "flashcard_reviews_card_id_flashcards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."flashcards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcard_reviews" ADD CONSTRAINT "flashcard_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mistake_entries" ADD CONSTRAINT "mistake_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mistake_entries" ADD CONSTRAINT "mistake_entries_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mistake_entries" ADD CONSTRAINT "mistake_entries_attempt_id_question_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."question_attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mistake_entries" ADD CONSTRAINT "mistake_entries_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mistake_entries" ADD CONSTRAINT "mistake_entries_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mistake_entries" ADD CONSTRAINT "mistake_entries_misconception_id_misconceptions_id_fk" FOREIGN KEY ("misconception_id") REFERENCES "public"."misconceptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_versions" ADD CONSTRAINT "note_versions_item_id_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."library_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_versions" ADD CONSTRAINT "note_versions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_retained_progress" ADD CONSTRAINT "pack_retained_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_packs" ADD CONSTRAINT "studio_packs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_events_user" ON "academic_events" USING btree ("user_id","due_at");--> statement-breakpoint
CREATE INDEX "doc_annotations_item" ON "document_annotations" USING btree ("item_id","page");--> statement-breakpoint
CREATE INDEX "flashcard_reviews_user" ON "flashcard_reviews" USING btree ("user_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "flashcards_due" ON "flashcards" USING btree ("user_id","subject_id","due_at");--> statement-breakpoint
CREATE INDEX "focus_sessions_user" ON "focus_sessions" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "mistakes_user_subject" ON "mistake_entries" USING btree ("user_id","subject_id","status");--> statement-breakpoint
CREATE INDEX "note_versions_item" ON "note_versions" USING btree ("item_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pack_retained_user_pack" ON "pack_retained_progress" USING btree ("user_id","pack_id");--> statement-breakpoint
CREATE UNIQUE INDEX "studio_user_pack" ON "studio_packs" USING btree ("user_id","pack_id");--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_models" ADD CONSTRAINT "learner_models_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_messages" ADD CONSTRAINT "tutor_messages_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exam_attempts_subject" ON "exam_attempts" USING btree ("user_id","subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_models_user_subject" ON "learner_models" USING btree ("user_id","subject_id");--> statement-breakpoint
CREATE INDEX "library_hash" ON "library_items" USING btree ("user_id","content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_user_subject_date" ON "study_plans" USING btree ("user_id","subject_id","plan_date");--> statement-breakpoint
CREATE INDEX "tutor_user_time" ON "tutor_messages" USING btree ("user_id","subject_id","created_at");--> statement-breakpoint
ALTER TABLE "installed_packs" ADD CONSTRAINT "installed_packs_source" CHECK ("installed_packs"."source" in ('bundled', 'catalogue', 'file', 'studio'));--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_kind" CHECK ("resources"."kind" in ('note', 'link', 'formula', 'diagram', 'viva'));--> statement-breakpoint
UPDATE "learner_models" SET "subject_id" = (SELECT "subject_id" FROM "student_profiles" WHERE "student_profiles"."user_id" = "learner_models"."user_id" LIMIT 1) WHERE "subject_id" IS NULL;--> statement-breakpoint
UPDATE "study_plans" SET "subject_id" = (SELECT "subject_id" FROM "student_profiles" WHERE "student_profiles"."user_id" = "study_plans"."user_id" LIMIT 1) WHERE "subject_id" IS NULL;--> statement-breakpoint
UPDATE "tutor_messages" SET "subject_id" = (SELECT "subject_id" FROM "student_profiles" WHERE "student_profiles"."user_id" = "tutor_messages"."user_id" LIMIT 1) WHERE "subject_id" IS NULL;--> statement-breakpoint
UPDATE "exam_attempts" SET "subject_id" = (SELECT "subject_id" FROM "exams" WHERE "exams"."id" = "exam_attempts"."exam_id" LIMIT 1) WHERE "subject_id" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "concepts_fts_idx" ON "concepts" USING gin (to_tsvector('english', coalesce("name",'') || ' ' || coalesce("summary",'') || ' ' || coalesce("intuition",'')));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "questions_fts_idx" ON "questions" USING gin (to_tsvector('english', coalesce("prompt",'') || ' ' || coalesce("explanation",'')));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "resources_fts_idx" ON "resources" USING gin (to_tsvector('english', coalesce("title",'') || ' ' || coalesce("body",'')));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "library_items_fts_idx" ON "library_items" USING gin (to_tsvector('english', coalesce("title",'') || ' ' || coalesce("body",'') || ' ' || coalesce("extracted_text",'')));