-- Apply before deploying the Prisma client. Existing Bunny IDs stay unchanged.
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "youtubeVideoId" TEXT;
