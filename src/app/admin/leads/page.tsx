import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/admin-guard";
import { can } from "@/lib/staff-roles";
import { leadsService } from "@/lib/services";
import { LeadsCrm } from "@/components/admin/leads-crm";

export const revalidate = 30;

export const metadata = {
  title: "العملاء",
};

export default async function AdminLeadsPage() {
  const { role } = await requireAdmin("leads");
  const showMoney = can(role, "payments");
  const [contacts, stats] = await Promise.all([
    leadsService.getCrmContacts(),
    leadsService.getCrmStats(),
  ]);

  // Serialize dates for the client component
  const serialized = contacts.map((c) => ({
    ...c,
    totalPaid: showMoney ? c.totalPaid : 0,
    createdAt: c.createdAt.toISOString(),
    lastLoginAt: c.lastLoginAt?.toISOString() ?? null,
    enrolledCourses: c.enrolledCourses.map((e) => ({
      ...e,
      completedAt: e.completedAt?.toISOString() ?? null,
    })),
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="العملاء" sub="كل اللي سجّلوا أو سابوا بياناتهم، عشان تتابعهم." />

      <LeadsCrm contacts={serialized} stats={stats} />
    </div>
  );
}
