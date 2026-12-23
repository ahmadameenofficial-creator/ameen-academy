import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/admin-guard";
import { offlineService } from "@/lib/services";
import { OfflineOverview } from "@/components/admin/offline/overview";

export const revalidate = 0;

export const metadata = {
  title: "الأوفلاين",
};

export default async function AdminOfflinePage() {
  await requireAdmin("offline");
  const data = await offlineService.getOverview();

  // تحويل التواريخ لنصوص عشان الـ client component
  const dueStudents = data.dueStudents.map((s) => ({
    ...s,
    nextDueDate: s.nextDueDate!.toISOString(),
  }));
  const pendingStudents = data.pendingStudents.map((s) => ({
    ...s,
    createdAt: s.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="الأوفلاين" sub="الجروبات والحضور والأقساط." />

      <OfflineOverview
        groups={data.groups}
        totals={data.totals}
        dueStudents={dueStudents}
        riskStudents={data.riskStudents}
        pendingStudents={pendingStudents}
      />
    </div>
  );
}
