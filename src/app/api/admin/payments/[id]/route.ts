import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminApi, unauthorized } from "@/lib/admin-api";
import { notifyPaymentApproved, settleNotifications } from "@/lib/notifications";
import { sendPaymentConfirmationEmail } from "@/lib/email";
import { referralService } from "@/lib/services";
import { auditLog } from "@/lib/audit";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PUT(req: Request, context: RouteContext) {
  const session = await requireAdminApi("payments");
  if (!session) return unauthorized();

  const { id } = await context.params;
  const { action } = await req.json();

  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "action لازم يكون approve أو reject" }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        user: { select: { name: true, email: true } },
        course: { select: { title: true } },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "الدفعة مش موجودة" }, { status: 404 });
    }

    if (payment.status !== "PENDING") {
      return NextResponse.json({ error: "الدفعة دي اتعالجت قبل كده" }, { status: 409 });
    }

    if (action === "approve") {
      await prisma.$transaction([
        prisma.payment.update({
          where: { id },
          data: { status: "PAID", paidAt: new Date() },
        }),
        prisma.enrollment.create({
          data: {
            userId: payment.userId,
            courseId: payment.courseId,
          },
        }),
      ]);

      // عمولة الإحالة للمُحيل (لو الطالب جه عن طريق لينك إحالة) — Idempotent
      await referralService
        .awardCommissionForPayment({
          id: payment.id,
          userId: payment.userId,
          amount: payment.amount,
        })
        .catch(() => {});

      await settleNotifications(notifyPaymentApproved(payment.userId, payment.course.title));

      sendPaymentConfirmationEmail(
        payment.user.email,
        payment.user.name || "مستخدم",
        payment.course.title
      ).catch(() => {});

      auditLog({
        userId: session.user.id,
        action: "payment.approve",
        target: id,
        details: `${payment.user.name} — ${payment.course.title} — ${payment.amount} قرش`,
      });

      revalidatePath("/admin/payments");
      revalidatePath("/admin/students");
      revalidatePath("/admin");

      return NextResponse.json({ message: "تم تأكيد الدفع وتسجيل الطالب" });
    } else {
      await prisma.payment.update({
        where: { id },
        data: { status: "FAILED" },
      });

      auditLog({
        userId: session.user.id,
        action: "payment.reject",
        target: id,
        details: `${payment.user.name} — ${payment.course.title}`,
      });

      revalidatePath("/admin/payments");

      return NextResponse.json({ message: "تم رفض الدفعة" });
    }
  } catch {
    return NextResponse.json({ error: "حصل مشكلة" }, { status: 500 });
  }
}
