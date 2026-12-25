import type { Prisma } from "@prisma/client";
import { getOwnerId } from "@/lib/admin-guard";
import { threadId } from "@/lib/brief/work-comments";
import { prisma } from "@/lib/prisma";

// طلب تقييم المهندس أحمد: صاحب العمل بيطلبه، وبيتقفل لوحده لما أحمد يكتب تقييم على العمل.
// الطلبات متسجلة في AuditLog (زي تفضيلات الإيميلات)، فمفيش جدول جديد في قاعدة البيانات.

export const ASK_ACTION = "work.ask";

export interface AhmedReview {
  state: "asked" | "done";
  /** اللي الطالب عايزه يركّز عليه */
  focus: string | null;
}

type WorkRef = { id: string; userId: string };

/** الأعمال اللي مش في الـ Map محدش طلب تقييمها لسه */
export async function getAhmedReviews(works: WorkRef[]): Promise<Map<string, AhmedReview>> {
  return works.length ? readReviews(prisma, await getOwnerId(), works) : new Map();
}

async function readReviews(db: Prisma.TransactionClient, ownerId: string | null, works: WorkRef[]): Promise<Map<string, AhmedReview>> {
  const ids = works.filter((w) => w.userId !== ownerId).map((w) => w.id);
  if (!ownerId || !ids.length) return new Map();
  const [asks, reviews] = await Promise.all([
    db.auditLog.findMany({ where: { action: ASK_ACTION, target: { in: ids } }, select: { target: true, details: true } }),
    db.comment.findMany({
      where: { postId: { in: ids.map(threadId) }, userId: ownerId, parentId: null, isDeleted: false },
      distinct: ["postId"],
      select: { postId: true },
    }),
  ]);
  const result = new Map<string, AhmedReview>(asks.map((a) => [a.target!, { state: "asked", focus: a.details }]));
  for (const r of reviews) result.set(r.postId.slice(threadId("").length), { state: "done", focus: null });
  return result;
}

/** طلب واحد مفتوح لكل طالب في المرة. isNew = false لو نفس الطلب متسجل قبل كده */
export async function askAhmed(work: WorkRef, focus: string | null): Promise<{ error: string } | { isNew: boolean }> {
  const ownerId = await getOwnerId();
  return prisma.$transaction(async (tx) => {
    // ضغطتين ورا بعض، أو عملين من تابين: التاني يستنى الأول
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${work.userId} FOR UPDATE`;
    const asks = await tx.auditLog.findMany({ where: { action: ASK_ACTION, userId: work.userId }, select: { target: true } });
    const asked = await tx.briefSubmission.findMany({
      where: { id: { in: [work.id, ...asks.flatMap((a) => a.target ?? [])] }, userId: work.userId, status: "PUBLISHED", brief: { isPublished: true } },
      select: { id: true, userId: true, brief: { select: { title: true } } },
    });
    const reviews = await readReviews(tx, ownerId, asked);
    const current = reviews.get(work.id)?.state;
    if (current === "done") return { error: "المهندس أحمد قيّم العمل ده خلاص" };
    if (current === "asked") return { isNew: false };
    const other = asked.find((w) => reviews.get(w.id)?.state === "asked");
    if (other) return { error: `عندك طلب مفتوح على «${other.brief.title}». أول ما المهندس أحمد يقيّمه تقدر تطلب تاني، أو الغيه واطلب ده.` };
    await tx.auditLog.create({ data: { userId: work.userId, action: ASK_ACTION, target: work.id, details: focus } });
    return { isNew: true };
  });
}

export async function cancelAsk(workId: string, userId: string) {
  await prisma.auditLog.deleteMany({ where: { action: ASK_ACTION, target: workId, userId } });
}
