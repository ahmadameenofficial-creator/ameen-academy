import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { usersDb } from "@/lib/db";
import { enrollmentService } from "@/lib/services";

export const dynamic = "force-dynamic";

/** باب واحد للكورس: المشترك بيفتح أول درس لسه مخلصهوش، وغيره بيروح لصفحة الكود */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) redirect("/register?callbackUrl=/start");
  const userId = session.user.id;

  const user = await usersDb.findUserById(userId);
  if (!user) redirect("/login");
  const course = await enrollmentService.getMainCourse();
  if (!course) redirect("/courses");

  const enrolled = await prisma.enrollment.count({ where: { userId, courseId: course.id } });
  if (!enrolled) {
    // اللي داخل بجوجل من غير رقم واتساب، صفحة /free بتاخد رقمه الأول.
    // المشترك بيعدّي من غير رقم، وإلا هيفضل يلف بين الصفحتين
    if (course.price > 0 || !user.phone) redirect("/free");
    await enrollmentService.enrollWithoutPayment(userId);
  }

  const next = await prisma.lesson.findFirst({
    where: { courseId: course.id, progress: { none: { userId, isCompleted: true } } },
    orderBy: [{ module: { order: "asc" } }, { order: "asc" }],
    select: { id: true },
  });
  redirect(next ? `/dashboard/courses/${course.slug}/lessons/${next.id}` : `/dashboard/courses/${course.slug}`);
}
