// ملف خفيف لوحده، عشان بيتحمّل مع كل تسجيل دخول
import { prisma } from "@/lib/prisma";
import { MAIN_COURSE_SLUG } from "@/lib/constants";
import { ifReady } from "./setup";


export const findCourse = () => prisma.course.findUnique({ where: { slug: MAIN_COURSE_SLUG }, select: { id: true, slug: true, title: true } });

export async function enroll(userId: string, courseId: string) {
  await prisma.enrollment.upsert({ where: { userId_courseId: { userId, courseId } }, create: { userId, courseId }, update: {} });
}

/** اللي اشترى قبل ما يعمل حساب: الكورس بيتفتحله أول ما يسجل بنفس الإيميل. مبيرميش أي خطأ عشان ميوقفش التسجيل */
export async function claimSales(userId: string, email: string) {
  try {
    const where = { email: email.trim().toLowerCase(), courseStep: "waiting" };
    const waiting = await ifReady(() => prisma.canvaSale.count({ where }));
    if (!waiting) return;
    const course = await findCourse();
    if (!course) return;
    await enroll(userId, course.id);
    await prisma.canvaSale.updateMany({ where, data: { courseStep: "done" } });
  } catch (error) {
    console.error("[sale] claim", error instanceof Error ? error.message : "unknown");
  }
}
