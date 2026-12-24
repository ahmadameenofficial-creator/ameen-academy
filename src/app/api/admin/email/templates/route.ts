import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { contentSchema } from "@/lib/campaign-input";
import type { EmailTemplate } from "@/lib/email-templates";
import { prisma } from "@/lib/prisma";

// القوالب المحفوظة متسجلة في AuditLog عشان متحتاجش جدول جديد. target = اسم القالب
const ACTION = "email.template";
const MAX_SAVED = 50;
const saveSchema = z.object({ name: z.string().trim().min(2).max(60), content: contentSchema });

export async function GET() {
  if (!(await requireAdminApi("email"))) return unauthorized();
  const rows = await prisma.auditLog.findMany({ where: { action: ACTION }, orderBy: { createdAt: "desc" }, take: MAX_SAVED });
  const templates: EmailTemplate[] = rows.flatMap((r) => {
    try {
      const content = contentSchema.safeParse(JSON.parse(r.details ?? ""));
      return content.success ? [{ id: r.id, name: r.target ?? "قالب", content: content.data }] : [];
    } catch {
      return [];
    }
  });
  return NextResponse.json({ templates });
}

/** حفظ بنفس الاسم بيحدّث القالب القديم */
export async function POST(req: Request) {
  const session = await requireAdminApi("email");
  if (!session) return unauthorized();
  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("اكتب اسم للقالب، وراجع العنوان والنص والرابط");
  const { name, content } = parsed.data;
  const data = { userId: session.user.id, details: JSON.stringify(content) };
  const old = await prisma.auditLog.findFirst({ where: { action: ACTION, target: name }, select: { id: true } });
  if (!old && (await prisma.auditLog.count({ where: { action: ACTION } })) >= MAX_SAVED) return badRequest(`وصلت لـ ${MAX_SAVED} قالب. امسح واحد الأول.`);
  const row = old
    ? await prisma.auditLog.update({ where: { id: old.id }, data })
    : await prisma.auditLog.create({ data: { ...data, action: ACTION, target: name } });
  return NextResponse.json({ template: { id: row.id, name, content } });
}

export async function DELETE(req: Request) {
  if (!(await requireAdminApi("email"))) return unauthorized();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("القالب مش موجود");
  await prisma.auditLog.deleteMany({ where: { id, action: ACTION } });
  return NextResponse.json({ ok: true });
}
