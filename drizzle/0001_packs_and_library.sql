CREATE TABLE "enrolments" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"diagnostic_completed_at" timestamp,
	"added_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "installed_packs" (
	"id" serial PRIMARY KEY NOT NULL,
	"pack_id" varchar(60) NOT NULL,
	"version" varchar(20) NOT NULL,
	"name" varchar(120) NOT NULL,
	"subject_id" integer NOT NULL,
	"audience" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"author" varchar(120) NOT NULL,
	"licence" varchar(60) NOT NULL,
	"source" varchar(16) DEFAULT 'bundled' NOT NULL,
	"content" jsonb NOT NULL,
	"installed_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "installed_packs_pack_id_unique" UNIQUE("pack_id"),
	CONSTRAINT "installed_packs_subject_id_unique" UNIQUE("subject_id"),
	CONSTRAINT "installed_packs_source" CHECK ("installed_packs"."source" in ('bundled', 'catalogue', 'file'))
);
--> statement-breakpoint
CREATE TABLE "library_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"kind" varchar(8) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text,
	"url" varchar(500),
	"file_name" varchar(200),
	"stored_name" varchar(80),
	"mime" varchar(120),
	"size" integer,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"subject_id" integer,
	"concept_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "library_kind" CHECK ("library_items"."kind" in ('note', 'file', 'link'))
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" serial PRIMARY KEY NOT NULL,
	"subject_id" integer NOT NULL,
	"concept_id" integer,
	"kind" varchar(8) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text,
	"url" varchar(500),
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "resources_kind" CHECK ("resources"."kind" in ('note', 'link'))
);
--> statement-breakpoint
ALTER TABLE "exams" DROP CONSTRAINT "exams_subject_id_subjects_id_fk";
--> statement-breakpoint
ALTER TABLE "student_profiles" DROP CONSTRAINT "student_profiles_subject_id_subjects_id_fk";
--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "grade" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "student_profiles" ALTER COLUMN "grade" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "subjects" ALTER COLUMN "grade" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "classrooms" ADD COLUMN "subject_id" integer;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installed_packs" ADD CONSTRAINT "installed_packs_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "enrolments_user_subject" ON "enrolments" USING btree ("user_id","subject_id");--> statement-breakpoint
CREATE INDEX "library_user" ON "library_items" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "resources_subject" ON "resources" USING btree ("subject_id");--> statement-breakpoint
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Keep the diagnostic each learner already finished: it now belongs to the subject they took it in.
INSERT INTO "enrolments" ("user_id", "subject_id", "diagnostic_completed_at", "added_at")
  SELECT "user_id", "subject_id", "diagnostic_completed_at", coalesce("onboarded_at", "created_at") FROM "student_profiles" WHERE "subject_id" IS NOT NULL
  ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Before packs there was only one subject, so an existing sample class belongs to it.
UPDATE "classrooms" SET "subject_id" = (SELECT "id" FROM "subjects" ORDER BY "id" LIMIT 1) WHERE "subject_id" IS NULL;--> statement-breakpoint
ALTER TABLE "student_profiles" DROP COLUMN "diagnostic_completed_at";
