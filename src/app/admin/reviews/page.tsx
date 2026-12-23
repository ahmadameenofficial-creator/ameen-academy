import { requireAdmin } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { ago } from "@/lib/admin-format";
import { Empty, PageHeader } from "@/components/admin/page-header";
import { ReviewToggle } from "@/components/admin/review-toggle";
import { MIN_REVIEWS } from "@/components/shared/student-reviews";
import { Stars } from "@/components/shared/stars";

export const dynamic = "force-dynamic";
export const metadata = { title: "آراء الطلبة" };

export default async function AdminReviewsPage() {
  await requireAdmin("courses");
  const reviews = await prisma.rating.findMany({
    orderBy: [{ isPinned: "asc" }, { createdAt: "desc" }],
    take: 200,
    select: { id: true, rating: true, comment: true, isPinned: true, createdAt: true, user: { select: { name: true } }, course: { select: { title: true } } },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="آراء الطلبة" sub={`كل اللي خلّص الكورس يقدر يكتب رأيه. اللي توافق عليه بيظهر في صفحة الكورس، ولما يبقوا ${MIN_REVIEWS} بيظهروا في الرئيسية وصفحة المنتورشيب.`} />
      {reviews.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <strong dir="auto">{r.user.name || "طالب"}</strong>
                  <Stars rating={r.rating} />
                  {r.isPinned && <span className="text-xs font-semibold text-green-700">ظاهر في الموقع</span>}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{r.course.title}، {ago(r.createdAt)}</p>
                <p dir="auto" className="mt-2 whitespace-pre-line break-words text-sm leading-7">{r.comment || <span className="text-muted-foreground">نجوم من غير كلام</span>}</p>
              </div>
              {r.comment && <ReviewToggle id={r.id} comment={r.comment} shown={r.isPinned} />}
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="مفيش آراء لسه">أول ما طالب يخلّص الكورس ويكتب رأيه هيظهر هنا.</Empty>
      )}
    </div>
  );
}
