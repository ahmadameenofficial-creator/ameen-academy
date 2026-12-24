import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/admin-guard";
import { EmailComposer } from "@/components/admin/email-composer";

export const metadata = { title: "الإيميل" };

export default async function AdminEmailPage() {
  await requireAdmin("email");
  return (
    <div className="space-y-6">
      <PageHeader title="الإيميل" sub="اكتب الإيميل اللي هتبعتله، واختار قالب، وعدّل عليه." />
      <EmailComposer />
    </div>
  );
}
