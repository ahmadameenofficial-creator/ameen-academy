import { getOwnerId } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";

// تعليقات أعمال الطلبة بتستخدم نفس جدول تعليقات المجتمع: كل عمل ليه منشور "حاوية"
// بـ id ثابت و isDeleted = true، فمبيظهرش في الفيد ولا بيتعد مع المنشورات.
export const threadId = (submissionId: string) => `work-${submissionId}`;

const userSelect = { id: true, name: true, image: true, role: true } as const;

export interface WorkComment {
  id: string;
  content: string;
  createdAt: string;
  parentId: string | null;
  user: { id: string; name: string; image: string | null; isTeam: boolean; isAhmed: boolean };
}

type Row = {
  id: string;
  content: string;
  createdAt: Date;
  parentId: string | null;
  user: { id: string; name: string; image: string | null; role: string };
};

const toDto = ({ user: { role, ...user }, createdAt, ...c }: Row, ownerId: string | null): WorkComment => ({
  id: c.id,
  content: c.content,
  parentId: c.parentId,
  createdAt: createdAt.toISOString(),
  user: { ...user, isTeam: role !== "STUDENT", isAhmed: user.id === ownerId },
});

const rowSelect = { id: true, content: true, createdAt: true, parentId: true, user: { select: userSelect } } as const;

export function findVisibleWork(id: string) {
  return prisma.briefSubmission.findFirst({
    where: { id, status: "PUBLISHED", brief: { isPublished: true } },
    select: { id: true, userId: true, imageUrl: true, thumbnailUrl: true, brief: { select: { title: true } } },
  });
}

export async function listWorkComments(submissionId: string): Promise<WorkComment[]> {
  const [ownerId, rows] = await Promise.all([
    getOwnerId(),
    prisma.comment.findMany({
      where: { postId: threadId(submissionId), isDeleted: false },
      orderBy: { createdAt: "asc" },
      take: 300,
      select: rowSelect,
    }),
  ]);
  // الرد على تعليق اتمسح بيختفي معاه
  const roots = new Set(rows.filter((r) => !r.parentId).map((r) => r.id));
  return rows.filter((r) => !r.parentId || roots.has(r.parentId)).map((r) => toDto(r, ownerId));
}

export async function countWorkComments(submissionIds: string[]): Promise<Map<string, number>> {
  if (!submissionIds.length) return new Map();
  const threads = await prisma.post.findMany({
    where: { id: { in: submissionIds.map(threadId) } },
    select: { id: true, commentsCount: true },
  });
  return new Map(threads.map((t) => [t.id.slice("work-".length), t.commentsCount]));
}

/** بيرجّع null لو التعليق اللي بنرد عليه مش موجود */
export async function addWorkComment(
  work: { id: string; userId: string },
  input: { userId: string; content: string; parentId?: string }
) {
  const postId = threadId(work.id);
  const target = input.parentId
    ? await prisma.comment.findFirst({
        where: { id: input.parentId, postId, isDeleted: false },
        select: { id: true, parentId: true, userId: true },
      })
    : null;
  if (input.parentId && !target) return null;

  await prisma.post.upsert({
    where: { id: postId },
    create: { id: postId, userId: work.userId, content: "", isDeleted: true },
    update: {},
  });
  const [row] = await prisma.$transaction([
    prisma.comment.create({
      // الردود مستوى واحد بس: الرد على رد بينزل تحت نفس التعليق الأصلي
      data: { postId, userId: input.userId, content: input.content, parentId: target ? target.parentId ?? target.id : null },
      select: rowSelect,
    }),
    prisma.post.update({ where: { id: postId }, data: { commentsCount: { increment: 1 } } }),
  ]);
  return { comment: toDto(row, await getOwnerId()), repliedToUserId: target?.userId };
}

export async function deleteWorkComment(submissionId: string, commentId: string, actor: { id: string; isAdmin: boolean }) {
  const postId = threadId(submissionId);
  return prisma.$transaction(async (tx) => {
    const own = await tx.comment.updateMany({
      where: { id: commentId, postId, isDeleted: false, ...(actor.isAdmin ? {} : { userId: actor.id }) },
      data: { isDeleted: true },
    });
    if (!own.count) return false;
    const replies = await tx.comment.updateMany({ where: { parentId: commentId, postId, isDeleted: false }, data: { isDeleted: true } });
    await tx.post.update({ where: { id: postId }, data: { commentsCount: { decrement: own.count + replies.count } } });
    return true;
  });
}
