import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { badRequest } from "@/lib/admin-api";
import { getOwnerId } from "@/lib/admin-guard";
import { askAhmed, cancelAsk } from "@/lib/brief/ahmed-review";
import { findVisibleWork } from "@/lib/brief/work-comments";
import { createNotification, settleNotifications } from "@/lib/notifications";

const schema = z.object({ focus: z.string().trim().max(200, "الكلام طويل، خليه في سطرين") });

interface Context {
  params: Promise<{ id: string }>;
}

const loginRequired = () => NextResponse.json({ error: "لازم تسجّل دخول" }, { status: 401 });
const notFound = () => NextResponse.json({ error: "العمل مش موجود" }, { status: 404 });

export async function POST(req: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return loginRequired();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.errors[0].message);
  const work = await findVisibleWork((await params).id);
  const ownerId = await getOwnerId();
  if (!work || !ownerId || work.userId !== session.user.id || work.userId === ownerId) return notFound();

  const focus = parsed.data.focus || null;
  const result = await askAhmed(work, focus);
  if ("error" in result) return NextResponse.json(result, { status: 409 });
  if (result.isNew) {
    const title = `${session.user.name || "طالب"} طالب تقييمك`;
    const message = focus ? `${work.brief.title}. عايز رأيك في: ${focus}` : work.brief.title;
    const link = "/admin/works?show=asked";
    await settleNotifications(
      createNotification({ userId: ownerId, type: "COMMENT", title, message, link, push: { title, body: message, link, tag: `ask:${work.id}` } })
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return loginRequired();
  await cancelAsk((await params).id, session.user.id);
  return NextResponse.json({ ok: true });
}
