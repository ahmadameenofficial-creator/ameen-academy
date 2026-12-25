import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { badRequest } from "@/lib/admin-api";
import { getStaff } from "@/lib/admin-guard";
import { findManagedWork, removeWork, updateWork, type WorkActor } from "@/lib/brief/manage-work";
import { isUploadOf } from "@/lib/work-image";

const schema = z
  .object({
    note: z.string().trim().max(1000, "الكلام طويل أوي").optional(),
    imageUrl: z.string().max(1000).optional(),
  })
  .refine((d) => d.note !== undefined || d.imageUrl !== undefined, "مفيش حاجة تتعدّل");

interface Context {
  params: Promise<{ id: string }>;
}

/** صلاحية الأدمن بتتقري من قاعدة البيانات مش من الجلسة */
async function getActor(): Promise<WorkActor | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return { id: session.user.id, isAdmin: (await getStaff())?.role === "ADMIN" };
}

const loginRequired = () => NextResponse.json({ error: "لازم تسجّل دخول" }, { status: 401 });
const notFound = () => NextResponse.json({ error: "العمل مش موجود" }, { status: 404 });

function refreshPages(id: string, slug: string) {
  revalidatePath(`/brief/submissions/${id}`);
  revalidatePath(`/brief/${slug}`);
}

export async function PATCH(req: Request, { params }: Context) {
  const actor = await getActor();
  if (!actor) return loginRequired();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.errors[0].message);
  if (parsed.data.imageUrl && !isUploadOf(parsed.data.imageUrl, actor.id)) return badRequest("ارفع الصورة من هنا الأول");

  const work = await findManagedWork((await params).id, actor);
  if (!work) return notFound();
  await updateWork(work, actor, parsed.data);
  refreshPages(work.id, work.brief.slug);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Context) {
  const actor = await getActor();
  if (!actor) return loginRequired();
  const work = await findManagedWork((await params).id, actor);
  if (!work) return notFound();
  await removeWork(work, actor);
  refreshPages(work.id, work.brief.slug);
  return NextResponse.json({ ok: true });
}
