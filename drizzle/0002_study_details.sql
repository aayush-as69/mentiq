ALTER TABLE "student_profiles" ADD COLUMN "study_level" varchar(16) DEFAULT 'school' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "board" varchar(60);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "course" varchar(60);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "branch" varchar(60);--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "year" integer;