import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { CONTACT_ACTION } from "@/lib/admin-data";

const schema = z.object({ studentId: z.string().min(1).max(40) });

/** بيتسجل لما حد من الفريق يفتح واتساب الطالب، عشان اتنين ميكلموش نفس الشخص */
export async function POST(req: Request) {
  const session = await requireAdminApi("contacts");
  if (!session) return unauthorized();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("الطالب مش محدد");
  const student = await prisma.user.findUnique({ where: { id: parsed.data.studentId }, select: { id: true, name: true } });
  if (!student) return badRequest("الطالب مش موجود");
  auditLog({ userId: session.user.id, action: CONTACT_ACTION, target: student.id, details: student.name });
  return NextResponse.json({ ok: true });
}
