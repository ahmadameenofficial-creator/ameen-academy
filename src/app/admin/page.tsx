import Link from "next/link";
import { requireAdmin } from "@/lib/admin-guard";
import { getHome } from "@/lib/admin-data";
import { ago, num, plural } from "@/lib/admin-format";
import { PHASE_LABEL } from "@/lib/student-phase";
import { PageHeader } from "@/components/admin/page-header";
import { WorkTile } from "@/components/admin/work-tile";

export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "لوحة التحكم" } };

export default async function AdminHomePage() {
  const { name, role } = await requireAdmin(null);
  const { waiting, todos, path, week, recent } = await getHome(role);
  const clear = !waiting?.length && !todos.length;

  return (
    <div className="space-y-12">
      <PageHeader
        title={waiting?.length ? `${plural(waiting.length, ["عمل", "عملين", "أعمال"])} في انتظار رأيك` : clear ? "مفيش حاجة مستنياك دلوقتي" : "المستني منك النهارده"}
        sub={`أهلاً ${name.split(" ")[0]}`}
      >
        {waiting && waiting.length > 4 && <Link href="/admin/works" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-600 hover:underline">شوفهم كلهم</Link>}
      </PageHeader>

      {!!waiting?.length && (
        <ul aria-label="أعمال مستنية تقييم" className="-mx-4 !mt-6 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:-mx-8 md:scroll-px-8 md:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {waiting.slice(0, 6).map((w, i) => (
            <li key={w.id} className={`w-[62vw] max-w-[15rem] shrink-0 snap-start lg:w-auto lg:max-w-none ${i > 3 ? "lg:hidden" : ""}`}>
              <WorkTile priority={i < 2} canManage={role === "ADMIN"} work={{ id: w.id, note: w.note, asked: w.asked, focus: w.focus, imageUrl: w.imageUrl, briefTitle: w.briefTitle, studentName: w.student.name, when: ago(w.createdAt), comments: w.comments }} />
            </li>
          ))}
        </ul>
      )}

      {todos.length > 0 && (
        <section aria-label="محتاج منك">
          {!!waiting?.length && <h2 className="mb-2 text-lg font-bold">وكمان</h2>}
          <ul className="divide-y divide-border border-y border-border">
            {todos.map((t) => (
              <li key={t.key} className="flex items-center gap-4 py-3">
                <p className="min-w-0 flex-1 text-sm">
                  <strong className="text-base">{plural(t.count, t.noun)}</strong> <span className="text-muted-foreground">{t.detail}</span>
                </p>
                <Link href={t.href} className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100">{t.action}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {path && (
        <section aria-labelledby="path-title">
          <h2 id="path-title" className="text-lg font-bold">رحلة الطالب</h2>
          <p className="mb-4 text-sm text-muted-foreground">الناس بتقف فين. دوس على أي خطوة تشوف مين فيها.</p>
          <ol className="space-y-1">
            {path.map((step) => {
              const share = path[0].value ? step.value / path[0].value : 0;
              return (
                <li key={step.label}>
                  <Link href={step.href} className="group grid min-h-11 grid-cols-[6.5rem_1fr_5.5rem] items-center gap-3 rounded-lg text-sm hover:bg-brand-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="ps-1">{step.label}</span>
                    <span aria-hidden className="block h-5"><span className="block h-full min-w-0.5 rounded-e bg-brand-500 transition-colors group-hover:bg-brand-600" style={{ width: `${share * 100}%` }} /></span>
                    <span className="tabular-nums"><strong className="text-base">{num(step.value)}</strong> <span className="text-muted-foreground">{num(Math.round(share * 100))}%</span></span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
        {week.length > 0 && (
          <section aria-labelledby="week-title">
            <h2 id="week-title" className="mb-2 text-lg font-bold">آخر 7 أيام</h2>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground"><tr><th scope="col"><span className="sr-only">الحاجة</span></th><th scope="col" className="py-2 text-end font-normal">الأسبوع ده</th><th scope="col" className="py-2 text-end font-normal">اللي فات</th></tr></thead>
              <tbody className="divide-y divide-border border-y border-border tabular-nums">
                {week.map((w) => (
                  <tr key={w.label}><th scope="row" className="py-3 text-start font-normal">{w.label}</th><td className="py-3 text-end text-base font-bold">{num(w.now)}</td><td className="py-3 text-end text-muted-foreground">{num(w.before)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {!!recent?.length && (
          <section aria-labelledby="recent-title">
            <div className="mb-2 flex items-center justify-between"><h2 id="recent-title" className="text-lg font-bold">آخر اللي سجّلوا</h2><Link href="/admin/students" className="text-sm font-semibold text-brand-600 hover:underline">كل الطلاب</Link></div>
            <ul className="divide-y divide-border border-y border-border text-sm">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/students/${s.id}`} className="flex min-h-12 items-center gap-3 hover:bg-brand-50/60">
                    <span dir="auto" className="min-w-0 flex-1 truncate text-right font-medium">{s.name}</span>
                    <span className="text-muted-foreground">{PHASE_LABEL[s.phase]}</span>
                    <span className="w-24 text-end text-muted-foreground">{ago(s.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
