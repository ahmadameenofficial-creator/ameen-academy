import type { Metadata } from "next";

// صفحات الدخول والتسجيل مالهاش مكان في نتايج البحث
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-8">
      {children}
    </div>
  );
}
