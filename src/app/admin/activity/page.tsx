import { getOwnerId, requireAdmin } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { dateTime } from "@/lib/admin-format";
import { Empty, PageHeader } from "@/components/admin/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "سجل الحركات" };

const ACTIONS: Record<string, string> = {
  "student.contact": "فتح واتساب لطالب",
  "review.show": "أظهر رأي طالب في الموقع",
  "review.hide": "أخفى رأي طالب من الموقع",
  "work.edit": "عدّل عمل طالب",
  "work.delete": "مسح عمل طالب",
  "student.ban": "حظر طالب",
  "student.unban": "فك حظر طالب",
  "student.delete": "مسح حساب طالب",
  "payment.approve": "أكّد دفعة",
  "payment.reject": "رفض دفعة",
  "team.role": "غيّر دور في الفريق",
  "team.promote": "ضاف حد للفريق",
  "team.remove": "شال حد من الفريق",
  "team.role_change": "غيّر دور في الفريق",
  "leads.export": "نزّل ملف العملاء",
  "email.comments.off": "وقّف إيميلات التعليقات",
  "email.comments.on": "رجّع إيميلات التعليقات",
  "email.send": "بعت إيميل لكل المسجلين",
  "sale.paid": "سجّل بيعة",
  "sale.pending": "سجّل بيعة مستنية الدفع",
  "sale.payment": "سجّل جزء من فلوس بيعة",
  "sale.customer": "عدّل بيانات عميل",
  "sale.cancelled": "لغى بيعة مستنية الدفع",
  "email.direct": "بعت إيميل لأشخاص محددين",
};

export default async function AdminActivityPage() {
  const me = await requireAdmin("activity");
  // بيانات عملاء أحمد متظهرش لأي أدمن تاني
  const sales = me.id === (await getOwnerId()) ? [] : [{ action: { startsWith: "sale." } }];
  const logs = await prisma.auditLog.findMany({ where: { action: { notIn: ["email.template", "work.ask"] }, NOT: sales }, orderBy: { createdAt: "desc" }, take: 150 });
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set(logs.map((l) => l.userId))] } }, select: { id: true, name: true } });
  const names = new Map(people.map((p) => [p.id, p.name]));
  return (
    <div className="space-y-6">
      <PageHeader title="سجل الحركات" sub="آخر 150 حركة مهمة: مين عملها وإمتى." />
      {logs.length === 0 ? <Empty title="مفيش حركات لسه">أي حظر أو تأكيد دفعة أو تغيير صلاحية هيتسجل هنا.</Empty> : (
        <ul className="divide-y divide-border border-y border-border text-sm">
          {logs.map((l) => (
            <li key={l.id} className="grid gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[1fr_auto]">
              <p><strong><bdi>{names.get(l.userId) ?? "عضو اتشال"}</bdi></strong> {ACTIONS[l.action] ?? l.action}{l.details && <span className="text-muted-foreground">: <bdi>{l.details}</bdi></span>}</p>
              <time dateTime={l.createdAt.toISOString()} className="text-xs text-muted-foreground sm:text-sm">{dateTime(l.createdAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
