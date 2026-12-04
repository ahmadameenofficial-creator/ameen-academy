import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { mentionIdsSchema, notifyMentions } from "@/lib/mentions";
import { mentionDisplayName } from "@/lib/mention-text";

const pageSize = 16;
const rateWindowMs = 10 * 60 * 1000;
const maxCommentsPerWindow = 12;
const opaqueId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const writeSchema = z.object({
  content: z.string().trim().min(1, "التعليق فاضي.").max(1000, "التعليق أطول من ١٠٠٠ حرف."),
  requestId: z.string().uuid(),
  mentions: mentionIdsSchema,
}).strict();
const deleteSchema = z.object({ commentId: opaqueId }).strict();

const publicCommentSelect = {
  id: true,
  content: true,
  createdAt: true,
  userId: true,
  user: { select: { name: true } },
} satisfies Prisma.BriefSubmissionCommentSelect;

type PublicCommentRow = Prisma.BriefSubmissionCommentGetPayload<{ select: typeof publicCommentSelect }>;
type Viewer = { id?: string; role?: string };
type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

function commentPayload(comment: PublicCommentRow, viewer?: Viewer | null) {
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: mentionDisplayName(comment.user.name) || "عضو الأكاديمية",
    canDelete: Boolean(viewer?.id && (viewer.id === comment.userId || viewer.role === "ADMIN")),
  };
}

function errorResponse(status: number, error: string, extraHeaders?: Record<string, string>) {
  return NextResponse.json({ error }, { status, headers: { ...headers, ...extraHeaders } });
}
function unavailable() {
  return errorResponse(404, "المشروع مش متاح.");
}
function acceptsJsonWrite(req: Request) {
  const mediaType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  return req.headers.get("sec-fetch-site") !== "cross-site" && mediaType === "application/json";
}


async function lockPublicSubmission(db: Prisma.TransactionClient, id: string) {
  // Keep the same public visibility gate for every write, including concurrent moderation.
  const visible = await db.$queryRaw<{ id: string }[]>`
    SELECT s.id
    FROM "BriefSubmission" s JOIN "Brief" b ON b.id = s."briefId"
    WHERE s.id = ${id} AND s.status = 'PUBLISHED' AND b."isPublished" = true
    FOR SHARE OF s, b
  `;
  return visible.length > 0;
}

export async function GET(req: Request, context: Context) {
  const { id } = await context.params;
  if (!opaqueId.safeParse(id).success) return unavailable();
  const query = new URL(req.url).searchParams;
  const cursor = query.get("before");
  const focus = query.get("focus");
  if ((cursor !== null && !opaqueId.safeParse(cursor).success) || (focus !== null && !opaqueId.safeParse(focus).success)) {
    return errorResponse(400, "صفحة التعليقات مش صالحة.");
  }
  try {
    const session = await auth();
    const result = await prisma.$transaction(async (db) => {
      const submission = await db.briefSubmission.findFirst({
        where: { id, status: "PUBLISHED", brief: { isPublished: true } },
        select: { id: true },
      });
      if (!submission) return { status: "missing" } as const;
      const anchor = cursor ? await db.briefSubmissionComment.findFirst({
        where: { id: cursor, submissionId: id },
        select: { id: true, createdAt: true },
      }) : null;
      if (cursor && !anchor) return { status: "invalid" } as const;
      const comments = await db.briefSubmissionComment.findMany({
        where: {
          submissionId: id,
          isDeleted: false,
          user: { isBanned: false },
          ...(anchor ? { OR: [
            { createdAt: { lt: anchor.createdAt } },
            { createdAt: anchor.createdAt, id: { lt: anchor.id } },
          ] } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: pageSize + 1,
        select: publicCommentSelect,
      });
      const focused = focus && !cursor && !comments.slice(0, pageSize).some((comment) => comment.id === focus)
        ? await db.briefSubmissionComment.findFirst({
            where: { id: focus, submissionId: id, isDeleted: false, user: { isBanned: false } },
            select: publicCommentSelect,
          })
        : null;
      return { status: "ok", comments, focused } as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    if (result.status === "missing") return unavailable();
    if (result.status === "invalid") return errorResponse(400, "صفحة التعليقات مش صالحة.");
    const page = result.comments.slice(0, pageSize);
    return NextResponse.json({
      comments: page.map((comment) => commentPayload(comment, session?.user)),
      focused: result.focused ? commentPayload(result.focused, session?.user) : null,
      nextCursor: result.comments.length > pageSize ? page.at(-1)?.id ?? null : null,
    }, { headers });
  } catch {
    return errorResponse(500, "معرفناش نجيب التعليقات. جرّب تاني.");
  }
}

export async function POST(req: Request, context: Context) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return errorResponse(401, "سجّل دخولك عشان تعلّق.");
  if (!acceptsJsonWrite(req)) return errorResponse(400, "الطلب مش صالح.");
  const { id } = await context.params;
  if (!opaqueId.safeParse(id).success) return unavailable();
  const input = writeSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return errorResponse(400, input.error.issues[0]?.message || "راجع نص التعليق.");
  const { content, requestId, mentions } = input.data;

  try {
    const result = await prisma.$transaction(async (db) => {
      const actor = await db.user.findUnique({ where: { id: userId }, select: { role: true, isBanned: true } });
      if (!actor || actor.isBanned) return { status: "forbidden" } as const;
      if (!await lockPublicSubmission(db, id)) return { status: "missing" } as const;

      // A durable per-account lock serializes rate and retry checks across serverless instances.
      await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"gallery-comment:" + userId}, 0))::text`;
      const existing = await db.briefSubmissionComment.findUnique({
        where: { submissionId_userId_requestId: { submissionId: id, userId, requestId } },
        select: { ...publicCommentSelect, isDeleted: true },
      });
      if (existing) {
        return existing.isDeleted || existing.content !== content
          ? { status: "duplicate" } as const
          : { status: "existing", comment: commentPayload(existing, { id: userId, role: actor.role }) } as const;
      }

      const now = Date.now();
      const attempts = await db.briefSubmissionComment.findMany({
        where: { userId, createdAt: { gte: new Date(now - rateWindowMs) } },
        select: { createdAt: true },
        orderBy: { createdAt: "desc" },
        take: maxCommentsPerWindow,
      });
      if (attempts.length === maxCommentsPerWindow) {
        const retryAfter = Math.max(1, Math.ceil((attempts[maxCommentsPerWindow - 1].createdAt.getTime() + rateWindowMs - now) / 1000));
        return { status: "rate", retryAfter } as const;
      }

      const comment = await db.briefSubmissionComment.create({
        data: { submissionId: id, userId, content, requestId },
        select: publicCommentSelect,
      });
      if (mentions?.length) {
        await notifyMentions({
          scope: "gallery",
          actorId: userId,
          content,
          mentionIds: mentions,
          href: `/brief/submissions/${id}#comment-${comment.id}`,
          db,
        });
      }
      return { status: "created", comment: commentPayload(comment, { id: userId, role: actor.role }) } as const;
    });
    if (result.status === "forbidden") return errorResponse(403, "الحساب ده مينفعش يكتب تعليق.");
    if (result.status === "missing") return unavailable();
    if (result.status === "duplicate") return errorResponse(409, "التعليق ده اتسجّل قبل كده.");
    if (result.status === "rate") return errorResponse(429, "تعليقات كتير في وقت قصير. استنى شوية وجرّب تاني.", { "Retry-After": String(result.retryAfter) });
    return NextResponse.json({ comment: result.comment }, { status: result.status === "created" ? 201 : 200, headers });
  } catch {
    return errorResponse(500, "معرفناش نحفظ التعليق. جرّب تاني.");
  }
}

export async function DELETE(req: Request, context: Context) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return errorResponse(401, "سجّل دخولك الأول.");
  if (!acceptsJsonWrite(req)) return errorResponse(400, "الطلب مش صالح.");
  const { id } = await context.params;
  if (!opaqueId.safeParse(id).success) return unavailable();
  const input = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return errorResponse(400, "التعليق مش صالح.");
  try {
    const result = await prisma.$transaction(async (db) => {
      const actor = await db.user.findUnique({ where: { id: userId }, select: { role: true, isBanned: true } });
      if (!actor || actor.isBanned) return "forbidden";
      if (!await lockPublicSubmission(db, id)) return "missing";
      const removed = await db.briefSubmissionComment.updateMany({
        where: {
          id: input.data.commentId,
          submissionId: id,
          isDeleted: false,
          ...(actor.role === "ADMIN" ? {} : { userId }),
        },
        data: { isDeleted: true },
      });
      return removed.count ? "ok" : "comment-missing";
    });
    if (result === "forbidden") return errorResponse(403, "الحساب ده مينفعش يحذف تعليق.");
    if (result === "missing") return unavailable();
    if (result === "comment-missing") return errorResponse(404, "التعليق مش متاح.");
    return new NextResponse(null, { status: 204, headers });
  } catch {
    return errorResponse(500, "معرفناش نحذف التعليق. جرّب تاني.");
  }
}
