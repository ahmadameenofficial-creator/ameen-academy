-- Apply to the isolated preview database first.
CREATE TABLE IF NOT EXISTS "BriefGenerationQuota" (
  "key" text PRIMARY KEY,
  "day" varchar(10) NOT NULL,
  "count" integer NOT NULL CHECK ("count" > 0)
);
CREATE INDEX IF NOT EXISTS "BriefSubmission_status_createdAt_id_idx"
  ON "BriefSubmission" ("status", "createdAt" DESC, "id" DESC);
