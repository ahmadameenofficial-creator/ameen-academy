import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { coursesDb, enrollmentsDb, progressDb } from "@/lib/db";
import { reviewSchema } from "@/lib/review";

/** رأي الطالب في الكورس. بيتقبل بس من اللي خلّص كل الدروس */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "لازم تسجل دخول" }, { status: 401 });
  const userId = session.user.id;

  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "اختار عدد النجوم الأول" }, { status: 400 });

  const course = await coursesDb.findCourseBySlugBasic((await params).slug);
  if (!course) return NextResponse.json({ error: "الكورس مش موجود" }, { status: 404 });

  const [enrollment, total, done, existing] = await Promise.all([
    enrollmentsDb.findEnrollment(userId, course.id),
    progressDb.countLessonsInCourse(course.id),
    progressDb.countCompletedLessons(userId, course.id),
    prisma.rating.findUnique({ where: { userId_courseId: { userId, courseId: course.id } }, select: { comment: true, isPinned: true } }),
  ]);
  if (!enrollment || !total || done < total) {
    return NextResponse.json({ error: "تقدر تقول رأيك بعد ما تخلّص كل الدروس" }, { status: 403 });
  }

  const { rating, comment } = parsed.data;
  // لو الرأي اتغيّر بعد ما اتوافق عليه، يرجع يستنى موافقة تاني
  const isPinned = Boolean(existing?.isPinned && existing.comment === comment);
  await prisma.rating.upsert({
    where: { userId_courseId: { userId, courseId: course.id } },
    create: { userId, courseId: course.id, rating, comment },
    update: { rating, comment, isPinned },
  });
  if (existing?.isPinned) {
    revalidatePath("/");
    revalidatePath("/mentorship");
  }
  return NextResponse.json({ ok: true });
}
