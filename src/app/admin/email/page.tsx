import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/admin-guard";
import { EmailComposer } from "@/components/admin/email-composer";

export const metadata = { title: "الإيميل" };

export default async function AdminEmailPage() {
  await requireAdmin("email");
  return (
    <div className="space-y-6">
      <PageHeader title="إيميل لكل المسجلين" />
      <EmailComposer />
    </div>
  );
}
