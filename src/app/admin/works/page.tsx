import { requireAdmin } from "@/lib/admin-guard";
import { getWorks } from "@/lib/admin-data";
import { ago, num } from "@/lib/admin-format";
import { Empty, PageHeader } from "@/components/admin/page-header";
import { FilterLinks } from "@/components/admin/filter-links";
import { WorkTile } from "@/components/admin/work-tile";

export const dynamic = "force-dynamic";
export const metadata = { title: "أعمال الطلبة" };

export default async function AdminWorksPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { role } = await requireAdmin("works");
  const { show } = await searchParams;
  const all = show === "all";
  const onlyAsked = show === "asked";
  const works = await getWorks();
  const waiting = works.filter((w) => w.waiting);
  const asked = works.filter((w) => w.asked);
  const shown = all ? works : onlyAsked ? asked : waiting;
  return (
    <div className="space-y-6">
      <PageHeader title="أعمال الطلبة" sub={`قيّم من هنا على طول، والطالب بيوصله إشعار بكلامك.${role === "ADMIN" ? " والتعديل والمسح من النقط اللي فوق الصورة." : ""}`} />
      <FilterLinks label="فلترة الأعمال" items={[
        { href: "/admin/works", label: "مستنية تقييم", count: waiting.length, active: !all && !onlyAsked },
        { href: "/admin/works?show=asked", label: "طلبوا تقييم أحمد", count: asked.length, active: onlyAsked },
        { href: "/admin/works?show=all", label: "كل الأعمال", count: works.length, active: all },
      ]} />
      {shown.length ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((w, i) => (
            <li key={w.id}><WorkTile priority={i < 4} canManage={role === "ADMIN"} work={{ id: w.id, note: w.note, asked: w.asked, focus: w.focus, imageUrl: w.imageUrl, briefTitle: w.briefTitle, studentName: w.student.name, when: ago(w.createdAt), comments: w.comments }} /></li>
          ))}
        </ul>
      ) : (
        <Empty title={all ? "مفيش أعمال لسه" : onlyAsked ? "مفيش طلبات تقييم دلوقتي" : "رديت على كل الأعمال"}>{onlyAsked ? "أول ما طالب يطلب تقييم المهندس أحمد لشغله هيظهر هنا." : all ? "أول ما طالب يرفع حل لبريف هيظهر هنا." : `${num(works.length)} عمل اترد عليهم. أي عمل جديد هيظهر هنا.`}</Empty>
      )}
    </div>
  );
}
