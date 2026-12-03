-- Additive only. Run before deploying the Prisma client that knows about gallery comments.
CREATE TABLE IF NOT EXISTS "BriefSubmissionComment" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BriefSubmissionComment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BriefSubmissionComment_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "BriefSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BriefSubmissionComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "BriefSubmissionComment_submissionId_userId_requestId_key"
  ON "BriefSubmissionComment" ("submissionId", "userId", "requestId");
CREATE INDEX IF NOT EXISTS "BriefSubmissionComment_submissionId_isDeleted_createdAt_id_idx"
  ON "BriefSubmissionComment" ("submissionId", "isDeleted", "createdAt" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "BriefSubmissionComment_userId_createdAt_idx"
  ON "BriefSubmissionComment" ("userId", "createdAt" DESC);
