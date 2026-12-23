-- أدوار الفريق. إضافة جدول جديد بس، ومش بيلمس أي بيانات موجودة.
CREATE TABLE IF NOT EXISTS "StaffAccess" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "role" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
