CREATE TABLE "chapters" (
	"id" serial PRIMARY KEY NOT NULL,
	"subject_id" integer NOT NULL,
	"slug" varchar(60) NOT NULL,
	"name" varchar(120) NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"description" text,
	CONSTRAINT "chapters_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "classrooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	"grade" integer NOT NULL,
	"join_code" varchar(24) NOT NULL,
	"teacher_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "classrooms_join_code_unique" UNIQUE("join_code")
);
--> statement-breakpoint
CREATE TABLE "concept_dependencies" (
	"id" serial PRIMARY KEY NOT NULL,
	"concept_id" integer NOT NULL,
	"related_concept_id" integer NOT NULL,
	"kind" varchar(16) DEFAULT 'prerequisite' NOT NULL,
	CONSTRAINT "concept_dep_kind" CHECK ("concept_dependencies"."kind" in ('prerequisite', 'related'))
);
--> statement-breakpoint
CREATE TABLE "concepts" (
	"id" serial PRIMARY KEY NOT NULL,
	"chapter_id" integer NOT NULL,
	"slug" varchar(60) NOT NULL,
	"name" varchar(120) NOT NULL,
	"topic" varchar(80),
	"difficulty" integer DEFAULT 2 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"summary" text NOT NULL,
	"key_ideas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"formulas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"intuition" text,
	"subconcepts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"keywords" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "concepts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "exam_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"exam_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"status" varchar(16) DEFAULT 'in_progress' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"submitted_at" timestamp,
	"question_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"marked" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"score" double precision,
	"concept_breakdown" jsonb,
	"mistake_analysis" jsonb,
	"recommendations" jsonb,
	CONSTRAINT "exam_attempts_status" CHECK ("exam_attempts"."status" in ('in_progress', 'grading', 'submitted'))
);
--> statement-breakpoint
CREATE TABLE "exams" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(160) NOT NULL,
	"subject_id" integer,
	"duration_minutes" integer DEFAULT 30 NOT NULL,
	"question_count" integer DEFAULT 20 NOT NULL,
	"distribution" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_models" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"overall_mastery" double precision DEFAULT 0 NOT NULL,
	"learning_velocity" double precision DEFAULT 0 NOT NULL,
	"difficulty_profile" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"strengths" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"needs_improvement" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"question_type_stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"hint_dependency" double precision DEFAULT 0 NOT NULL,
	"calibration" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"current_focus_slug" varchar(60),
	"total_attempts" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "learner_models_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "learning_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"kind" varchar(16) DEFAULT 'practice' NOT NULL,
	"focus_concept_slug" varchar(60),
	"questions_answered" integer DEFAULT 0 NOT NULL,
	"correct_count" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"ended_at" timestamp,
	CONSTRAINT "learning_sessions_kind" CHECK ("learning_sessions"."kind" in ('practice', 'diagnostic', 'exam'))
);
--> statement-breakpoint
CREATE TABLE "mastery_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"concept_id" integer NOT NULL,
	"mastery" double precision DEFAULT 0.5 NOT NULL,
	"confidence" double precision DEFAULT 0.5 NOT NULL,
	"accuracy" double precision DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"correct" integer DEFAULT 0 NOT NULL,
	"avg_time_seconds" double precision DEFAULT 0 NOT NULL,
	"difficulty_handled" integer DEFAULT 0 NOT NULL,
	"recent_results" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trend" varchar(16) DEFAULT 'new' NOT NULL,
	"hint_rate" double precision DEFAULT 0 NOT NULL,
	"last_practiced_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mastery_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"concept_id" integer NOT NULL,
	"mastery" double precision NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "misconceptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(40) NOT NULL,
	"concept_id" integer NOT NULL,
	"name" varchar(200) NOT NULL,
	"description" text NOT NULL,
	"trigger_patterns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"severity" integer DEFAULT 2 NOT NULL,
	"base_confidence" double precision DEFAULT 0.85 NOT NULL,
	"correct_model" text NOT NULL,
	"intervention" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"related_question_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "misconceptions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "question_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"question_id" integer NOT NULL,
	"concept_id" integer NOT NULL,
	"session_id" integer,
	"context" varchar(16) DEFAULT 'practice' NOT NULL,
	"answer" text,
	"is_correct" boolean NOT NULL,
	"time_seconds" integer DEFAULT 0 NOT NULL,
	"self_confidence" double precision,
	"hints_used" integer DEFAULT 0 NOT NULL,
	"error_type" varchar(24) DEFAULT 'none' NOT NULL,
	"difficulty" integer DEFAULT 2 NOT NULL,
	"question_type" varchar(24) DEFAULT 'mcq' NOT NULL,
	"mastery_before" double precision,
	"mastery_after" double precision,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "attempts_context" CHECK ("question_attempts"."context" in ('diagnostic', 'practice', 'exam'))
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(40) NOT NULL,
	"concept_id" integer NOT NULL,
	"subconcept" varchar(120),
	"difficulty" integer DEFAULT 2 NOT NULL,
	"type" varchar(24) NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb,
	"correct_answer" text NOT NULL,
	"tolerance" double precision,
	"unit" varchar(24),
	"keywords" jsonb,
	"explanation" text NOT NULL,
	"hints" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"prerequisite_slugs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"misconception_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"distractor_map" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"wrong_patterns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"learning_objective" text NOT NULL,
	"estimated_seconds" integer DEFAULT 60 NOT NULL,
	"requires_reasoning" boolean DEFAULT false NOT NULL,
	"is_diagnostic" boolean DEFAULT false NOT NULL,
	"validated" boolean DEFAULT true NOT NULL,
	"source" varchar(24) DEFAULT 'curated' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "questions_code_unique" UNIQUE("code"),
	CONSTRAINT "questions_difficulty" CHECK ("questions"."difficulty" between 1 and 4),
	CONSTRAINT "questions_source" CHECK ("questions"."source" in ('curated', 'ai_generated'))
);
--> statement-breakpoint
CREATE TABLE "reasoning_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"attempt_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"reasoning" text NOT NULL,
	"misconception_id" integer,
	"error_type" varchar(24) DEFAULT 'none' NOT NULL,
	"confidence" double precision DEFAULT 0 NOT NULL,
	"analysis" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"provider" varchar(24) DEFAULT 'rules' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_schedules" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"concept_id" integer NOT NULL,
	"due_at" timestamp NOT NULL,
	"interval_days" double precision DEFAULT 1 NOT NULL,
	"ease" double precision DEFAULT 2.3 NOT NULL,
	"repetitions" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"last_reviewed_at" timestamp,
	"last_result" varchar(16)
);
--> statement-breakpoint
CREATE TABLE "student_misconceptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"misconception_id" integer NOT NULL,
	"occurrences" integer DEFAULT 1 NOT NULL,
	"correct_after" integer DEFAULT 0 NOT NULL,
	"status" varchar(16) DEFAULT 'active' NOT NULL,
	"last_confidence" double precision DEFAULT 0.8 NOT NULL,
	"first_detected_at" timestamp DEFAULT now() NOT NULL,
	"last_detected_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	CONSTRAINT "student_misc_status" CHECK ("student_misconceptions"."status" in ('active', 'improving', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "student_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"classroom_id" integer,
	"subject_id" integer,
	"grade" integer DEFAULT 10 NOT NULL,
	"exam" varchar(80),
	"confidence" integer DEFAULT 3 NOT NULL,
	"goals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pace" varchar(16) DEFAULT 'steady' NOT NULL,
	"daily_minutes" integer DEFAULT 45 NOT NULL,
	"target_score" integer,
	"weekly_goal" integer DEFAULT 30 NOT NULL,
	"onboarded_at" timestamp,
	"diagnostic_completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "student_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "study_plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"plan_date" varchar(10) NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"generated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(60) NOT NULL,
	"name" varchar(120) NOT NULL,
	"grade" integer NOT NULL,
	"curriculum" varchar(60) NOT NULL,
	"description" text,
	CONSTRAINT "subjects_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "teacher_insights" (
	"id" serial PRIMARY KEY NOT NULL,
	"classroom_id" integer NOT NULL,
	"concept_id" integer,
	"kind" varchar(24) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"student_count" integer DEFAULT 0 NOT NULL,
	"severity" varchar(12) DEFAULT 'medium' NOT NULL,
	"ai_generated" boolean DEFAULT false NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"role" varchar(12) NOT NULL,
	"content" text NOT NULL,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_badges" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"code" varchar(40) NOT NULL,
	"awarded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_dependencies" ADD CONSTRAINT "concept_dependencies_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_dependencies" ADD CONSTRAINT "concept_dependencies_related_concept_id_concepts_id_fk" FOREIGN KEY ("related_concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concepts" ADD CONSTRAINT "concepts_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_models" ADD CONSTRAINT "learner_models_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mastery_records" ADD CONSTRAINT "mastery_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mastery_records" ADD CONSTRAINT "mastery_records_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mastery_snapshots" ADD CONSTRAINT "mastery_snapshots_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mastery_snapshots" ADD CONSTRAINT "mastery_snapshots_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "misconceptions" ADD CONSTRAINT "misconceptions_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempts" ADD CONSTRAINT "question_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempts" ADD CONSTRAINT "question_attempts_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempts" ADD CONSTRAINT "question_attempts_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempts" ADD CONSTRAINT "question_attempts_session_id_learning_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."learning_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reasoning_attempts" ADD CONSTRAINT "reasoning_attempts_attempt_id_question_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."question_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reasoning_attempts" ADD CONSTRAINT "reasoning_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reasoning_attempts" ADD CONSTRAINT "reasoning_attempts_misconception_id_misconceptions_id_fk" FOREIGN KEY ("misconception_id") REFERENCES "public"."misconceptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_schedules" ADD CONSTRAINT "review_schedules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_schedules" ADD CONSTRAINT "review_schedules_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_misconceptions" ADD CONSTRAINT "student_misconceptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_misconceptions" ADD CONSTRAINT "student_misconceptions_misconception_id_misconceptions_id_fk" FOREIGN KEY ("misconception_id") REFERENCES "public"."misconceptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_insights" ADD CONSTRAINT "teacher_insights_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_insights" ADD CONSTRAINT "teacher_insights_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_messages" ADD CONSTRAINT "tutor_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "concept_dep_unique" ON "concept_dependencies" USING btree ("concept_id","related_concept_id","kind");--> statement-breakpoint
CREATE INDEX "exam_attempts_user_status" ON "exam_attempts" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "learning_sessions_user" ON "learning_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mastery_user_concept" ON "mastery_records" USING btree ("user_id","concept_id");--> statement-breakpoint
CREATE INDEX "snapshots_user_time" ON "mastery_snapshots" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "attempts_user_time" ON "question_attempts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "attempts_concept" ON "question_attempts" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "attempts_session" ON "question_attempts" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "questions_concept_idx" ON "questions" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "reasoning_user" ON "reasoning_attempts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "review_user_concept" ON "review_schedules" USING btree ("user_id","concept_id");--> statement-breakpoint
CREATE INDEX "review_due" ON "review_schedules" USING btree ("user_id","due_at");--> statement-breakpoint
CREATE UNIQUE INDEX "student_misc_unique" ON "student_misconceptions" USING btree ("user_id","misconception_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_user_date" ON "study_plans" USING btree ("user_id","plan_date");--> statement-breakpoint
CREATE INDEX "tutor_user_time" ON "tutor_messages" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "badge_user_code" ON "user_badges" USING btree ("user_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "users_single_local" ON "users" USING btree ("is_sample") WHERE "users"."is_sample" = false;