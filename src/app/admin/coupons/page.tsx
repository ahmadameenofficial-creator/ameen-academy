import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { CouponManager } from "./coupon-manager";

export const metadata = { title: "أكواد الخصم" };

export default async function AdminCouponsPage() {
  await requireAdmin("coupons");
  const coupons = await prisma.coupon.findMany({
    orderBy: { createdAt: "desc" },
    include: { course: { select: { title: true } } },
  });

  const courses = await prisma.course.findMany({
    select: { id: true, title: true },
    orderBy: { title: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="أكواد الخصم" />

      <CouponManager
        initialCoupons={coupons.map((c) => ({
          ...c,
          expiresAt: c.expiresAt?.toISOString() || null,
          createdAt: c.createdAt.toISOString(),
          courseName: c.course?.title || null,
        }))}
        courses={courses}
      />
    </div>
  );
}
