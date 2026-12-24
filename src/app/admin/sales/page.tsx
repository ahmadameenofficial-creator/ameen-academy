import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { SalesApp } from "@/components/admin/sales-app";
import { getOwner } from "@/lib/admin-guard";
import { listSales } from "@/lib/sales";
import { bookReady } from "@/lib/sales/book";
import { ifReady } from "@/lib/sales/setup";

export const dynamic = "force-dynamic";
// تطبيق لوحده على الموبايل، باسمه وأيقونته
export const metadata: Metadata = {
  title: "بيع جديد",
  manifest: "/sales.webmanifest",
  icons: { icon: "/images/sales-192.png", apple: "/images/sales-180.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "بيع جديد" },
};

export default async function SalesPage() {
  if (!(await getOwner())) redirect("/admin");
  const state = await ifReady(async () => ({ sales: await listSales(), book: await bookReady() }));
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader title="بيع جديد" />
      <SalesApp initial={state ?? { setup: true }} />
    </div>
  );
}
