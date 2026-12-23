import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

// إيقاف نوع إيميلات من لينك جوه الإيميل، من غير تسجيل دخول.
// الاختيار متسجل في AuditLog (آخر حركة هي السارية) عشان ميحتاجش جدول جديد.
export type EmailKind = "comments" | "tips";
const TOKEN_PREFIX: Record<EmailKind, string> = { comments: "comment-email", tips: "tips-email" };

export function emailToken(kind: EmailKind, userId: string) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET missing");
  return createHmac("sha256", secret).update(`${TOKEN_PREFIX[kind]}:${userId}`).digest("base64url");
}

export function isValidEmailToken(kind: EmailKind, userId: string, token: string) {
  const expected = Buffer.from(emailToken(kind, userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function emailsOff(kind: EmailKind, userId: string) {
  const last = await prisma.auditLog.findFirst({
    where: { userId, action: { in: [`email.${kind}.off`, `email.${kind}.on`] } },
    orderBy: { createdAt: "desc" },
    select: { action: true },
  });
  return last?.action === `email.${kind}.off`;
}

export async function setEmails(kind: EmailKind, userId: string, enabled: boolean) {
  if ((await emailsOff(kind, userId)) === !enabled) return;
  await prisma.auditLog.create({ data: { userId, action: `email.${kind}.${enabled ? "on" : "off"}` } });
}

export const commentEmailToken = (userId: string) => emailToken("comments", userId);
export const isValidCommentEmailToken = (userId: string, token: string) => isValidEmailToken("comments", userId, token);
export const commentEmailsOff = (userId: string) => emailsOff("comments", userId);
export const setCommentEmails = (userId: string, enabled: boolean) => setEmails("comments", userId, enabled);
