import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { emailsOff, isValidEmailToken } from "@/lib/comment-email-prefs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "إيميلات البداية", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function TipsEmailsPage({ searchParams }: { searchParams: Promise<{ u?: string; t?: string }> }) {
  const { u, t } = await searchParams;
  const valid = typeof u === "string" && typeof t === "string" && isValidEmailToken("tips", u, t);
  const off = valid && (await emailsOff("tips", u));
  const query = valid ? new URLSearchParams({ u, t, ...(off ? { on: "1" } : {}) }) : null;

  return (
    <main dir="rtl" className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center px-4 py-16 text-center">
      <h1 className="text-balance text-2xl font-bold">{!valid ? "اللينك ده مش شغال" : off ? "وقفنا إيميلات التذكير" : "توقف إيميلات التذكير؟"}</h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        {!valid ? "افتح اللينك من آخر إيميل وصلك." : off ? "حسابك والكورس شغالين زي ما هم." : "مش هنبعتلك تذكير بالكورس ولا بالبريفات."}
      </p>
      {query ? (
        <form method="post" action={`/api/email/tips?${query}`} className="mt-8">
          <Button type="submit" size="lg" variant={off ? "outline" : "default"}>{off ? "رجّعها تاني" : "وقف الإيميلات"}</Button>
        </form>
      ) : (
        <Link href="/" className="mt-8 font-semibold text-brand-600 hover:underline">روح للموقع</Link>
      )}
    </main>
  );
}
