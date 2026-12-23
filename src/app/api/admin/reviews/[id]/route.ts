import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";

const schema = z.object({ show: z.boolean(), comment: z.string().max(2000) });

/** إظهار رأي طالب في الموقع أو إخفاؤه */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminApi("courses");
  if (!session) return unauthorized();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("البيانات مش مظبوطة");

  const { id } = await params;
  // بنطابق النص عشان الموافقة تبقى على الكلام اللي الأدمن شافه، مش على تعديل حصل بعده
  const { count } = await prisma.rating.updateMany({
    where: { id, comment: parsed.data.comment },
    data: { isPinned: parsed.data.show },
  });
  if (!count) return badRequest("الرأي اتغيّر أو اتمسح، حدّث الصفحة");

  auditLog({ userId: session.user.id, action: parsed.data.show ? "review.show" : "review.hide", target: id });
  revalidatePath("/");
  revalidatePath("/mentorship");
  return NextResponse.json({ ok: true });
}
