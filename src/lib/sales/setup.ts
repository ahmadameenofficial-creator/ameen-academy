import { prisma } from "@/lib/prisma";
import { isMissingTable } from "@/lib/admin-guard";

/** إضافة جداول وأعمدة جديدة بس، ومبيلمسش أي جدول أو بيانات موجودة */
export const SALES_SQL = [
  `CREATE TABLE IF NOT EXISTS "CanvaSale" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "whatsapp" TEXT,
    "pack" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "notes" TEXT,
    "wantBook" BOOLEAN NOT NULL,
    "wantCourse" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "startsOn" DATE,
    "endsOn" DATE,
    "paidAt" TIMESTAMP(3),
    "courseStep" TEXT NOT NULL DEFAULT 'none',
    "courseAt" TIMESTAMP(3),
    "courseError" TEXT,
    "emailStep" TEXT NOT NULL DEFAULT 'none',
    "emailAt" TIMESTAMP(3),
    "emailError" TEXT,
    "emailContent" JSONB,
    "bookSentOn" DATE,
    "sheetStep" TEXT NOT NULL DEFAULT 'none',
    "sheetAt" TIMESTAMP(3),
    "sheetError" TEXT,
    "sheetForce" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CanvaSale_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "CanvaSale_email_idx" ON "CanvaSale"("email")`,
  `CREATE INDEX IF NOT EXISTS "CanvaSale_createdAt_idx" ON "CanvaSale"("createdAt")`,
  `ALTER TABLE "CanvaSale" ADD COLUMN IF NOT EXISTS "dueOn" DATE`,
  `ALTER TABLE "CanvaSale" ADD COLUMN IF NOT EXISTS "early" BOOLEAN NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS "SalePayment" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SalePayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SalePayment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "CanvaSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "SalePayment_saleId_idx" ON "SalePayment"("saleId")`,
  `CREATE TABLE IF NOT EXISTS "PrivateFile" (
    "version" TEXT NOT NULL,
    "part" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PrivateFile_pkey" PRIMARY KEY ("version", "part")
  )`,
  `CREATE INDEX IF NOT EXISTS "PrivateFile_name_ready_idx" ON "PrivateFile"("name", "ready")`,
];

export async function setupSales() {
  await prisma.$transaction(SALES_SQL.map((sql) => prisma.$executeRawUnsafe(sql)));
}

/** null = جدول أو عمود لسه متعملش */
export async function ifReady<T>(query: () => Promise<T>): Promise<T | null> {
  try {
    return await query();
  } catch (error) {
    if (isMissingTable(error) || (error as { code?: string }).code === "P2022") return null;
    throw error;
  }
}
