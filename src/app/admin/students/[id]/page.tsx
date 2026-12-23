import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconMail } from "@tabler/icons-react";
import { requireAdmin } from "@/lib/admin-guard";
import { getStudent } from "@/lib/admin-data";
import { ago, day, money, num } from "@/lib/admin-format";
import { can } from "@/lib/staff-roles";
import { canResizeImage } from "@/lib/work-image";
import { PageHeader } from "@/components/admin/page-header";
import { StudentMenu } from "@/components/admin/students/student-menu";
import { WhatsAppButton } from "@/components/admin/students/whatsapp-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "ملف الطالب" };

const PAYMENT: Record<string, string> = { PENDING: "مستنية تأكيد", PAID: "مدفوعة", FAILED: "مرفوضة", REFUNDED: "مستردة" };

function Section({ title, empty, children }: { title: string; empty?: string; children?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {empty ? <p className="border-y border-border py-4 text-sm text-muted-foreground">{empty}</p> : children}
    </section>
  );
}

export default async function AdminStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { role } = await requireAdmin("students");
  const s = await getStudent((await params).id, role);
  if (!s) notFound();

  const facts: [string, React.ReactNode][] = [
    ["سجّل", day(s.createdAt)],
    ["آخر دخول", s.lastLoginAt ? ago(s.lastLoginAt) : "مدخلش"],
    ...(s.lastLesson ? [["آخر درس فتحه", <>{s.lastLesson.lesson.title}، {ago(s.lastLesson.updatedAt)}</>] as [string, React.ReactNode]] : []),
    ...(can(role, "contacts") ? [["آخر تواصل", s.lastContactAt ? ago(s.lastContactAt) : "محدش كلمه"] as [string, React.ReactNode]] : []),
    ...(s.email ? [["الإيميل", <bdi key="e" className="break-all">{s.email}</bdi>] as [string, React.ReactNode]] : []),
    ...(s.phone ? [["الموبايل", <bdi key="p" dir="ltr">{s.phone}</bdi>] as [string, React.ReactNode]] : []),
    ...(s.offlineStudent ? [["الأوفلاين", can(role, "offline") ? <Link key="o" className="font-semibold text-brand-600 hover:underline" href={`/admin/offline/${s.offlineStudent.group.id}`}>{s.offlineStudent.group.name}</Link> : s.offlineStudent.group.name] as [string, React.ReactNode]] : []),
  ];

  return (
    <div className="space-y-10">
      <PageHeader back={{ href: "/admin/students", label: "الطلاب" }} title={<bdi>{s.name}</bdi>}>
        {s.phone && <WhatsAppButton withLabel studentId={s.id} name={s.name} phone={s.phone} />}
        {s.email && <a href={`mailto:${s.email}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100"><IconMail size={18} aria-hidden /> إيميل</a>}
        <StudentMenu id={s.id} name={s.name} isBanned={s.isBanned} canBan={can(role, "ban")} canDelete={can(role, "delete")} />
      </PageHeader>
      {s.isBanned && <p className="!mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">الحساب محظور{s.bannedReason && `: ${s.bannedReason}`}</p>}

      <div className="grid gap-10 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-10 max-lg:order-2">
          <Section title="الكورسات" empty={s.courses.length ? undefined : "لسه مدخلش أي كورس."}>
            <ul className="divide-y divide-border border-y border-border">
              {s.courses.map((c) => {
                const pct = c.completedAt ? 100 : c.total ? Math.min(100, Math.round((c.done / c.total) * 100)) : 0;
                return (
                  <li key={c.id} className="space-y-2 py-4">
                    <div className="flex items-baseline justify-between gap-4"><p className="font-semibold">{c.title}</p><p className="shrink-0 text-sm tabular-nums text-muted-foreground">{num(c.done)} من {num(c.total)} درس</p></div>
                    <div role="progressbar" aria-label={`تقدمه في ${c.title}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-brand-100"><div className="h-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
                    <p className="text-xs text-muted-foreground">دخله {ago(c.enrolledAt)}{c.completedAt && `، وخلّصه ${ago(c.completedAt)}`}</p>
                  </li>
                );
              })}
            </ul>
          </Section>
          <Section title="أعماله" empty={s.briefSubmissions.length ? undefined : "لسه مرفعش أي عمل."}>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {s.briefSubmissions.map((w) => (
                <li key={w.id}>
                  <Link href={`/brief/submissions/${w.id}#comments`} className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="relative block aspect-[4/5] overflow-hidden rounded-xl border border-border bg-muted">
                      <Image src={w.thumbnailUrl || w.imageUrl} alt="" fill unoptimized={!canResizeImage(w.thumbnailUrl || w.imageUrl)} sizes="(min-width: 640px) 220px, 45vw" className="object-contain" />
                    </span>
                    <span className="mt-2 line-clamp-1 text-sm font-medium group-hover:text-brand-700">{w.brief.title}</span>
                    <span className="text-xs text-muted-foreground">{ago(w.createdAt)}{w.status !== "PUBLISHED" && "، مخفي"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
          {!!s.payments?.length && (
            <Section title="المدفوعات">
              <ul className="divide-y divide-border border-y border-border text-sm">
                {s.payments.map((p) => (
                  <li key={p.id} className="flex min-h-12 items-center justify-between gap-4 py-2"><span className="min-w-0 truncate">{p.course.title}</span><span className="shrink-0 text-muted-foreground">{PAYMENT[p.status]}</span><strong className="shrink-0 tabular-nums">{money(p.amount)}</strong></li>
                ))}
              </ul>
            </Section>
          )}
          {s.certificates.length > 0 && (
            <Section title="الشهادات">
              <ul className="divide-y divide-border border-y border-border text-sm">{s.certificates.map((c) => <li key={c.id} className="flex min-h-12 items-center justify-between gap-4"><span>{c.course.title}</span><span className="text-muted-foreground">{day(c.issuedAt)}</span></li>)}</ul>
            </Section>
          )}
        </div>
        <dl className="h-fit divide-y divide-border border-y border-border text-sm max-lg:order-1">
          {facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-3 lg:block"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 font-medium max-lg:text-end">{value}</dd></div>)}
        </dl>
      </div>
    </div>
  );
}
