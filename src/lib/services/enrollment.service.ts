import { enrollmentsDb, progressDb, coursesDb } from "@/lib/db";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { couponDiscount, couponProblem } from "@/lib/coupon";
import { prisma } from "@/lib/prisma";

export function getMainCourse() {
  return coursesDb.findMainCourse();
}

/**
 * دخول فوري من غير دفع: الكورس سعره صفر، أو معاه كود بيغطي السعر كله.
 * أي حاجة غير كده لازم تعدّي على صفحة الدفع. Idempotent.
 */
export async function enrollWithoutPayment(userId: string, rawCode?: string, courseId?: string) {
  const course = courseId
    ? await prisma.course.findFirst({ where: { id: courseId, isPublished: true }, select: { id: true, slug: true, price: true } })
    : await coursesDb.findMainCourse();
  if (!course) throw new NotFoundError("الكورس مش متاح دلوقتي");

  if (await enrollmentsDb.findEnrollment(userId, course.id)) return { slug: course.slug };
  if (course.price === 0) {
    await prisma.enrollment.createMany({ data: [{ userId, courseId: course.id }], skipDuplicates: true });
    return { slug: course.slug };
  }

  const code = rawCode?.toUpperCase().trim();
  if (!code) throw new ValidationError("اكتب الكود الأول");

  await prisma.$transaction(async (tx) => {
    const coupon = await tx.coupon.findUnique({ where: { code } });
    const problem = couponProblem(coupon, course);
    if (!coupon || problem) throw new ValidationError(problem ?? "الكود مش صحيح");
    if (couponDiscount(coupon, course.price) < course.price) {
      throw new ValidationError("الكود ده خصم مش دخول مجاني، استخدمه في صفحة الدفع");
    }
    // ضغطتين ورا بعض = اشتراك واحد واستخدام واحد
    const { count } = await tx.enrollment.createMany({ data: [{ userId, courseId: course.id }], skipDuplicates: true });
    if (!count) return;
    const used = await tx.coupon.updateMany({
      where: { id: coupon.id, isActive: true, ...(coupon.maxUses ? { usedCount: { lt: coupon.maxUses } } : {}) },
      data: { usedCount: { increment: 1 } },
    });
    if (!used.count) throw new ConflictError("الكود خلص");
  });
  return { slug: course.slug };
}

export async function getDashboardData(userId: string) {
  const enrollments = await enrollmentsDb.findUserEnrollments(userId);
  const courseIds = enrollments.map((e) => e.course.id);
  const completedProgress = await progressDb.getCompletedLessonsByCourse(userId, courseIds);

  const completedCounts = new Map<string, number>();
  for (const p of completedProgress) {
    const cid = p.lesson.courseId;
    completedCounts.set(cid, (completedCounts.get(cid) ?? 0) + 1);
  }

  return enrollments.map((enrollment) => {
    const totalLessons = enrollment.course._count.lessons;
    const completedCount = completedCounts.get(enrollment.course.id) ?? 0;
    const progress = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

    return {
      ...enrollment,
      completedCount,
      totalLessons,
      progress,
      isCompleted: progress === 100,
    };
  });
}
