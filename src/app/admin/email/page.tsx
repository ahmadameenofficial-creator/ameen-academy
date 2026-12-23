import { EmailComposer } from "@/components/admin/email-composer";

export const metadata = { title: "إيميل للطلاب — لوحة التحكم" };

export default function AdminEmailPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">إيميل لكل المسجلين</h1>
      <EmailComposer />
    </div>
  );
}
