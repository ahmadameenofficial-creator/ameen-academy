import { NextResponse } from "next/server";
import { getStaff } from "@/lib/admin-guard";
import { unauthorized } from "@/lib/admin-api";
import { can } from "@/lib/staff-roles";
import { prisma } from "@/lib/prisma";

export interface SearchHit {
  id: string;
  kind: "طالب" | "درس" | "مقال";
  title: string;
  hint: string | null;
  href: string;
}

export async function GET(req: Request) {
  const staff = await getStaff();
  if (!staff) return unauthorized();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ hits: [] });

  const match = { contains: q, mode: "insensitive" as const };
  const contacts = can(staff.role, "contacts");
  const [students, lessons, posts] = await Promise.all([
    can(staff.role, "students")
      ? prisma.user.findMany({
          where: { role: "STUDENT", OR: [{ name: match }, ...(contacts ? [{ email: match }, { phone: { contains: q } }] : [])] },
          take: 6,
          select: { id: true, name: true, email: true },
        })
      : [],
    can(staff.role, "courses")
      ? prisma.lesson.findMany({ where: { title: match }, take: 5, select: { id: true, title: true, courseId: true, course: { select: { title: true } } } })
      : [],
    can(staff.role, "blog") ? prisma.blogPost.findMany({ where: { title: match }, take: 4, select: { id: true, title: true, slug: true } }) : [],
  ]);
  const hits: SearchHit[] = [
    ...students.map((s) => ({ id: s.id, kind: "طالب" as const, title: s.name || s.email, hint: contacts ? s.email : null, href: `/admin/students/${s.id}` })),
    ...lessons.map((l) => ({ id: l.id, kind: "درس" as const, title: l.title, hint: l.course.title, href: `/admin/courses/${l.courseId}` })),
    ...posts.map((p) => ({ id: p.id, kind: "مقال" as const, title: p.title, hint: null, href: "/admin/blog" })),
  ];
  return NextResponse.json({ hits }, { headers: { "Cache-Control": "no-store" } });
}
