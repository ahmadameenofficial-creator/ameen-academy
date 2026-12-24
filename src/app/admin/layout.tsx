import type { Metadata } from "next";
import { getOwner, requireAdmin } from "@/lib/admin-guard";
import { Logo } from "@/components/shared/logo";
import { AdminBottomBar, AdminSidebar } from "@/components/admin/shell/admin-nav";
import { CommandSearch } from "@/components/admin/shell/command-search";

export const metadata: Metadata = {
  title: { default: "لوحة التحكم", template: "%s | لوحة التحكم" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { name, role } = await requireAdmin(null);
  const owner = !!(await getOwner());
  return (
    <div className="min-h-dvh bg-background lg:ps-60">
      <a href="#admin-main" className="sr-only z-50 rounded-lg bg-brand-600 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4">روح للمحتوى</a>
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 flex-col border-e border-brand-100 bg-[#FBF7FF] lg:flex">
        <div className="space-y-4 p-3 pb-4">
          <div className="px-3 pt-2"><Logo variant="icon" href="/admin" /></div>
          <CommandSearch role={role} />
        </div>
        <AdminSidebar name={name} role={role} owner={owner} />
      </aside>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background px-4 lg:hidden">
        <Logo variant="icon" href="/admin" />
        <CommandSearch role={role} compact />
      </div>
      <main id="admin-main" className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:px-8 lg:pb-16 lg:pt-10">{children}</main>
      <AdminBottomBar name={name} role={role} owner={owner} />
    </div>
  );
}
