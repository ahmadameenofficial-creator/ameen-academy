import { Prisma } from "@prisma/client";
import { del, head } from "@vercel/blob";
import { after } from "next/server";
import { auditLog } from "@/lib/audit";
import { ASK_ACTION } from "@/lib/brief/ahmed-review";
import { revokeForSubmission } from "@/lib/brief/gamification";
import { threadId } from "@/lib/brief/work-comments";
import { prisma } from "@/lib/prisma";
import { canResizeImage, isUploadOf } from "@/lib/work-image";

// تعديل ومسح عمل من المعرض: لصاحبه، أو للأدمن الكامل في أي عمل.

export interface WorkActor {
  id: string;
  isAdmin: boolean;
}

const workSelect = {
  id: true, userId: true, imageUrl: true, createdAt: true,
  user: { select: { name: true } },
  brief: { select: { slug: true, title: true } },
} as const;

type Work = Prisma.BriefSubmissionGetPayload<{ select: typeof workSelect }>;

/** بيرجّع null لو العمل مش موجود أو مش بتاعه، من غير ما يفرّق بينهم */
export function findManagedWork(id: string, actor: WorkActor): Promise<Work | null> {
  return prisma.briefSubmission.findFirst({
    where: { id, ...(actor.isAdmin ? {} : { userId: actor.id }) },
    select: workSelect,
  });
}

export async function updateWork(work: Work, actor: WorkActor, input: { note?: string; imageUrl?: string }) {
  const newImage = input.imageUrl && input.imageUrl !== work.imageUrl ? input.imageUrl : null;
  await prisma.briefSubmission.update({
    where: { id: work.id },
    data: {
      ...(input.note !== undefined && { note: input.note || null }),
      // تقييم الـ AI كان على الصورة القديمة
      ...(newImage && { imageUrl: newImage, thumbnailUrl: null, aiScore: null, aiFeedback: Prisma.DbNull }),
    },
  });
  if (newImage) deleteImageLater(work);
  logAdmin("work.edit", work, actor);
}

export async function removeWork(work: Work, actor: WorkActor) {
  const removed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.briefSubmission.deleteMany({ where: { id: work.id } });
    if (!count) return false; // ضغطتين ورا بعض: النقط بتتخصم مرة واحدة
    await tx.post.deleteMany({ where: { id: threadId(work.id) } }); // التعليقات بتتمسح معاه
    await tx.notification.deleteMany({ where: { link: `/brief/submissions/${work.id}#comments` } });
    await tx.auditLog.deleteMany({ where: { action: ASK_ACTION, target: work.id } });
    await revokeForSubmission(tx, work.userId);
    return true;
  });
  if (!removed) return;
  deleteImageLater(work);
  logAdmin("work.delete", work, actor);
}

function logAdmin(action: "work.edit" | "work.delete", work: Work, actor: WorkActor) {
  if (actor.id === work.userId) return;
  auditLog({ userId: actor.id, action, target: work.id, details: `${work.user.name || "طالب"}، ${work.brief.title}` });
}

/** بيمسح ملف الصورة نفسه بعد الرد. لو فشل العمل بيفضل ممسوح من الموقع عادي */
function deleteImageLater(work: Work) {
  after(async () => {
    try {
      if (!canResizeImage(work.imageUrl)) return;
      if (await prisma.briefSubmission.count({ where: { imageUrl: work.imageUrl } })) return;
      if (await isWorkFile(work)) await del(work.imageUrl);
    } catch (error) {
      console.error("[works] image cleanup failed", error instanceof Error ? error.message : "");
    }
  });
}

/**
 * لينك الصورة بييجي من المتصفح، فلازم نتأكد إنها بتاعة صاحب العمل قبل ما نمسح الملف.
 * الصور القديمة مكانتش في فولدر باسم صاحبها: بنقبلها لو اترفعت قبل العمل بدقايق.
 */
async function isWorkFile(work: Work) {
  if (isUploadOf(work.imageUrl, work.userId)) return true;
  if (!/^\/uploads\/[^/]+$/.test(new URL(work.imageUrl).pathname)) return false;
  const age = work.createdAt.getTime() - (await head(work.imageUrl)).uploadedAt.getTime();
  return age >= 0 && age < 10 * 60_000;
}
