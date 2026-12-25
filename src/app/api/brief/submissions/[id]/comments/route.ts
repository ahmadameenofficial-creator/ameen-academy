import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { badRequest } from "@/lib/admin-api";
import { getOwnerId } from "@/lib/admin-guard";
import { addWorkComment, deleteWorkComment, findVisibleWork, listWorkComments } from "@/lib/brief/work-comments";
import { notifyWorkComment, settleNotifications } from "@/lib/notifications";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";

const schema = z.object({
  content: z.string().trim().min(1, "اكتب رأيك الأول").max(1000, "التعليق طويل أوي"),
  parentId: z.string().max(40).optional(),
});

interface Context {
  params: Promise<{ id: string }>;
}

const loginRequired = () => NextResponse.json({ error: "لازم تسجّل دخول" }, { status: 401 });
const notFound = () => NextResponse.json({ error: "العمل مش موجود" }, { status: 404 });

export async function GET(_req: Request, { params }: Context) {
  const { id } = await params;
  if (!(await findVisibleWork(id))) return notFound();
  return NextResponse.json({ comments: await listWorkComments(id) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return loginRequired();
  const actor = { id: session.user.id, name: session.user.name || "حد", isTeam: session.user.role !== "STUDENT" };

  // الأدمن بيعلّق على أعمال كتير ورا بعض، فالحد بتاع السبام مش عليه
  if (!actor.isTeam && !rateLimit(`comment:${actor.id}`, RATE_LIMITS.comment).success) {
    return NextResponse.json({ error: "استنى شوية قبل ما تعلّق تاني" }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.errors[0].message);

  const { id } = await params;
  const work = await findVisibleWork(id);
  if (!work) return notFound();

  const added = await addWorkComment(work, { userId: actor.id, ...parsed.data });
  if (!added) return NextResponse.json({ error: "التعليق اللي بترد عليه اتمسح" }, { status: 404 });

  const recipients = new Map<string, "work" | "reply">([[work.userId, "work"]]);
  if (added.repliedToUserId) recipients.set(added.repliedToUserId, "reply");
  recipients.delete(actor.id);
  const isReview = !parsed.data.parentId && actor.id === (await getOwnerId());
  await settleNotifications(
    ...[...recipients].map(([userId, kind]) =>
      notifyWorkComment({ userId, kind, work: { id: work.id, title: work.brief.title, imageUrl: work.thumbnailUrl || work.imageUrl }, actor: { ...actor, isReview }, text: parsed.data.content })
    )
  );
  return NextResponse.json({ comment: added.comment }, { status: 201 });
}

export async function DELETE(req: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return loginRequired();
  const commentId = new URL(req.url).searchParams.get("comment");
  if (!commentId) return badRequest("التعليق مش محدد");
  const { id } = await params;
  const deleted = await deleteWorkComment(id, commentId, { id: session.user.id, isAdmin: session.user.role === "ADMIN" });
  return deleted ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "التعليق مش موجود" }, { status: 404 });
}
