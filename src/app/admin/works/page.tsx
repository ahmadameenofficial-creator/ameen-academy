import { requireAdmin } from "@/lib/admin-guard";
import { getWorks } from "@/lib/admin-data";
import { ago, num } from "@/lib/admin-format";
import { Empty, PageHeader } from "@/components/admin/page-header";
import { FilterLinks } from "@/components/admin/filter-links";
import { WorkTile } from "@/components/admin/work-tile";

export const dynamic = "force-dynamic";
export const metadata = { title: "أعمال الطلبة" };

export default async function AdminWorksPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin("works");
  const all = (await searchParams).show === "all";
  const works = await getWorks();
  const waiting = works.filter((w) => w.waiting);
  const shown = all ? works : waiting;
  return (
    <div className="space-y-6">
      <PageHeader title="أعمال الطلبة" sub="علّق من هنا على طول، والطالب بيوصله إشعار بكلامك." />
      <FilterLinks label="فلترة الأعمال" items={[
        { href: "/admin/works", label: "مستنية تعليق", count: waiting.length, active: !all },
        { href: "/admin/works?show=all", label: "كل الأعمال", count: works.length, active: all },
      ]} />
      {shown.length ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((w, i) => (
            <li key={w.id}><WorkTile priority={i < 4} work={{ id: w.id, imageUrl: w.imageUrl, briefTitle: w.briefTitle, studentName: w.student.name, when: ago(w.createdAt), comments: w.comments }} /></li>
          ))}
        </ul>
      ) : (
        <Empty title={all ? "مفيش أعمال لسه" : "رديت على كل الأعمال"}>{all ? "أول ما طالب يرفع حل لبريف هيظهر هنا." : `${num(works.length)} عمل اترد عليهم. أي عمل جديد هيظهر هنا.`}</Empty>
      )}
    </div>
  );
}
