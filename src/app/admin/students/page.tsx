import Link from "next/link";
import { IconSearch } from "@tabler/icons-react";
import { requireAdmin } from "@/lib/admin-guard";
import { getStudents, type StudentRow } from "@/lib/admin-data";
import { ago, num, plural } from "@/lib/admin-format";
import { can } from "@/lib/staff-roles";
import { getInitials } from "@/lib/utils";
import { Empty, PageHeader } from "@/components/admin/page-header";
import { FilterLinks } from "@/components/admin/filter-links";
import { PhaseTag } from "@/components/admin/students/phase-tag";
import { WhatsAppButton } from "@/components/admin/students/whatsapp-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "الطلاب" };

const PAGE_SIZE = 30;
const FILTERS: { key: string; label: string; test: (s: StudentRow) => boolean; quiet?: boolean }[] = [
  { key: "", label: "الكل", test: () => true },
  { key: "not-started", label: "لسه مبدأش", test: (s) => s.phase === "not-started" },
  { key: "active", label: "ماشي", test: (s) => s.phase === "active" },
  { key: "stalled", label: "واقف", test: (s) => s.phase === "stalled" },
  { key: "done", label: "خلّص", test: (s) => s.phase === "done" },
  { key: "no-course", label: "سجّل بس", test: (s) => s.phase === "no-course" },
  { key: "banned", label: "محظور", test: (s) => s.isBanned, quiet: true },
  // جايين من لينكات الرئيسية
  { key: "enrolled", label: "دخلوا الكورس", test: (s) => s.phase !== "no-course", quiet: true },
  { key: "started", label: "بدأوا الدروس", test: (s) => s.phase !== "no-course" && s.phase !== "not-started", quiet: true },
];

export default async function AdminStudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; phase?: string; contact?: string; page?: string }> }) {
  const { role } = await requireAdmin("students");
  const params = await searchParams;
  const all = await getStudents(role);
  const contacts = can(role, "contacts");
  const filter = FILTERS.find((f) => f.key === (params.phase ?? "")) ?? FILTERS[0];
  const q = (params.q ?? "").trim().toLowerCase();
  const digits = q.replace(/\D/g, "").replace(/^0/, "");

  // نفس شروط "كلمهم" في الرئيسية
  const freshOnly = params.contact === "none";
  const cutoff = Date.now() - 14 * 86_400_000;
  const rows = all.filter(filter.test).filter((s) => !freshOnly || (!s.lastContactAt && !s.isBanned && s.createdAt.getTime() >= cutoff)).filter((s) =>
    !q || s.name.toLowerCase().includes(q) || s.email?.toLowerCase().includes(q) || (digits.length >= 4 && s.phone?.replace(/\D/g, "").includes(digits)));

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(params.page) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const href = (next: Record<string, string>) => {
    const sp = new URLSearchParams(Object.entries({ q: params.q ?? "", phase: filter.key, contact: params.contact ?? "", ...next }).filter(([, v]) => v));
    return `/admin/students${sp.size ? `?${sp}` : ""}`;
  };
  const tabs = FILTERS.filter((f) => !f.quiet || f.key === filter.key || (f.key === "banned" && all.some(f.test)));

  return (
    <div className="space-y-6">
      <PageHeader title="الطلاب" sub={freshOnly ? "سجّلوا آخر أسبوعين ولسه مبدأوش، ومحدش كلمهم." : undefined}>
        <form action="/admin/students" role="search" className="relative w-full sm:w-72">
          {filter.key && <input type="hidden" name="phase" value={filter.key} />}
          <IconSearch size={17} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input name="q" type="search" defaultValue={params.q} aria-label="ابحث في الطلاب" placeholder={contacts ? "اسم، إيميل، أو رقم…" : "اسم الطالب…"}
            className="h-11 w-full rounded-lg border border-input bg-background pe-3 ps-10 text-base focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:text-sm" />
        </form>
      </PageHeader>
      <FilterLinks label="مرحلة الطالب" items={tabs.map((f) => ({ href: href({ phase: f.key, contact: "", page: "" }), label: f.label, count: all.filter(f.test).length, active: f.key === filter.key }))} />

      {shown.length === 0 ? (
        <Empty title="مفيش طلاب هنا">{q ? <>مفيش حد بـ &quot;{params.q}&quot;. <Link href={href({ q: "" })} className="font-semibold text-brand-600 hover:underline">امسح البحث</Link></> : "جرّب مرحلة تانية من فوق."}</Empty>
      ) : (
        <>
          <table className="!mt-2 w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="py-3 text-start font-normal">الطالب</th>
                <th scope="col" className="hidden py-3 text-start font-normal sm:table-cell">الكورس</th>
                <th scope="col" className="hidden py-3 text-start font-normal lg:table-cell">سجّل</th>
                <th scope="col" className="hidden py-3 text-start font-normal lg:table-cell">آخر دخول</th>
                {contacts && <th scope="col" className="w-28 py-3 text-end font-normal"><span className="hidden sm:inline">تواصل</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((s) => (
                <tr key={s.id} className="group relative hover:bg-brand-50/50">
                  <td className="w-full max-w-0 py-2.5 pe-3 sm:w-[36%]">
                    <div className="flex items-center gap-3">
                      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{getInitials(s.name)}</span>
                      <div className="min-w-0">
                        <Link href={`/admin/students/${s.id}`} dir="auto" className="block truncate text-right font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring">
                          {s.name}
                        </Link>
                        {s.isBanned && <span className="block text-xs font-medium text-red-700">محظور</span>}
                        {s.email && <p dir="ltr" className="hidden truncate text-right text-xs text-muted-foreground sm:block">{s.email}</p>}
                        <div className="sm:hidden"><PhaseTag phase={s.phase} done={s.completedLessons} total={s.totalLessons} /></div>
                      </div>
                    </div>
                  </td>
                  <td className="hidden py-2.5 pe-3 sm:table-cell"><PhaseTag phase={s.phase} done={s.completedLessons} total={s.totalLessons} /></td>
                  <td className="hidden py-2.5 pe-3 text-muted-foreground lg:table-cell">{ago(s.createdAt)}</td>
                  <td className="hidden py-2.5 pe-3 text-muted-foreground lg:table-cell">{s.lastLoginAt ? ago(s.lastLoginAt) : "مدخلش"}</td>
                  {contacts && (
                    <td className="py-1.5 text-end">
                      <div className="relative z-10 inline-flex items-center gap-1">
                        {s.lastContactAt && <span className="hidden text-xs text-muted-foreground md:inline">اتكلم {ago(s.lastContactAt)}</span>}
                        {s.phone ? <WhatsAppButton studentId={s.id} name={s.name} phone={s.phone} /> : <span className="whitespace-nowrap text-xs text-muted-foreground">من غير رقم</span>}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <nav aria-label="صفحات القايمة" className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{plural(rows.length, ["طالب", "طالبين", "طلاب"])}{pages > 1 && `، صفحة ${num(page)} من ${num(pages)}`}</span>
            <span className="flex gap-2">
              {page > 1 && <Link href={href({ page: String(page - 1) })} className="inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-brand-700 hover:bg-brand-50">السابق</Link>}
              {page < pages && <Link href={href({ page: String(page + 1) })} className="inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-brand-700 hover:bg-brand-50">التالي</Link>}
            </span>
          </nav>
        </>
      )}
    </div>
  );
}
