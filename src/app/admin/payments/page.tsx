import { requireAdmin } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { dateTime, money } from "@/lib/admin-format";
import { Badge } from "@/components/ui/badge";
import { Empty, PageHeader } from "@/components/admin/page-header";
import { FilterLinks } from "@/components/admin/filter-links";
import { PaymentActions } from "./payment-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "المدفوعات" };

const STATUS = {
  PENDING: { label: "مستنية تأكيد", variant: "warning" },
  PAID: { label: "مدفوعة", variant: "success" },
  FAILED: { label: "مرفوضة", variant: "danger" },
  REFUNDED: { label: "مستردة", variant: "soft" },
} as const;
const METHOD: Record<string, string> = { vodafone_cash: "فودافون كاش", instapay: "إنستاباي" };
type Status = keyof typeof STATUS;

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin("payments");
  const wanted = (await searchParams).status;
  const status = wanted && wanted in STATUS ? (wanted as Status) : null;
  const [payments, counts] = await Promise.all([
    prisma.payment.findMany({
      where: status ? { status } : {},
      include: { user: { select: { name: true, email: true, phone: true } }, course: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.payment.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amount: true } }),
  ]);
  const count = (s: Status) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const total = counts.reduce((sum, c) => sum + c._count._all, 0);
  const paid = counts.find((c) => c.status === "PAID")?._sum.amount ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader title="المدفوعات" sub={`المحصّل من الكورسات: ${money(paid)}`} />
      <FilterLinks label="حالة الدفعة" items={[
        { href: "/admin/payments", label: "الكل", count: total, active: !status },
        ...(Object.keys(STATUS) as Status[]).filter((s) => s === "PENDING" || count(s) > 0).map((s) => ({ href: `/admin/payments?status=${s}`, label: STATUS[s].label, count: count(s), active: status === s })),
      ]} />
      {payments.length === 0 ? (
        <Empty title={status === "PENDING" ? "مفيش دفعات مستنية" : "مفيش مدفوعات لسه"}>أي دفعة جديدة هتظهر هنا عشان تأكّدها.</Empty>
      ) : (
        <ul className="!mt-0 divide-y divide-border border-b border-border">
          {payments.map((p) => {
            const meta = p.metadata as { transactionRef?: string; senderPhone?: string } | null;
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-semibold"><bdi>{p.user.name}</bdi></p>
                  <p className="truncate text-sm text-muted-foreground">{p.course.title}</p>
                  <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span>{dateTime(p.createdAt)}</span>
                    {p.method && <span>{METHOD[p.method.toLowerCase()] ?? p.method}</span>}
                    {meta?.transactionRef && <span>رقم العملية <bdi>{meta.transactionRef}</bdi></span>}
                    {meta?.senderPhone && <span>من <bdi dir="ltr">{meta.senderPhone}</bdi></span>}
                  </p>
                </div>
                <strong className="tabular-nums">{money(p.amount)}</strong>
                {p.status === "PENDING" ? <PaymentActions paymentId={p.id} /> : <Badge variant={STATUS[p.status].variant}>{STATUS[p.status].label}</Badge>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
