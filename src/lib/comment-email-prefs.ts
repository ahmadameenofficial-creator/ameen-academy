import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

// إيقاف إيميلات التعليقات من لينك جوه الإيميل، من غير تسجيل دخول.
// الاختيار متسجل في AuditLog (آخر حركة هي السارية) عشان ميحتاجش جدول جديد.
const OFF = "email.comments.off";
const ON = "email.comments.on";

export function commentEmailToken(userId: string) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET missing");
  return createHmac("sha256", secret).update(`comment-email:${userId}`).digest("base64url");
}

export function isValidCommentEmailToken(userId: string, token: string) {
  const expected = Buffer.from(commentEmailToken(userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function commentEmailsOff(userId: string) {
  const last = await prisma.auditLog.findFirst({
    where: { userId, action: { in: [OFF, ON] } },
    orderBy: { createdAt: "desc" },
    select: { action: true },
  });
  return last?.action === OFF;
}

export async function setCommentEmails(userId: string, enabled: boolean) {
  if ((await commentEmailsOff(userId)) === !enabled) return;
  await prisma.auditLog.create({ data: { userId, action: enabled ? ON : OFF } });
}
