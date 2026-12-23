import { prisma } from "@/lib/prisma";

/** مدة الكورس = مجموع مدد دروسه، بتتحدّث مع أي تعديل في الدروس */
export async function syncCourseDuration(courseId: string) {
  const { _sum } = await prisma.lesson.aggregate({ where: { courseId }, _sum: { duration: true } });
  await prisma.course.update({ where: { id: courseId }, data: { duration: _sum.duration ?? 0 } });
}
