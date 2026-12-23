import Link from "next/link";
import { IconArrowLeft } from "@tabler/icons-react";

/** دعوة للكورس المجاني — مكان واحد لكل صفحات المدونة */
export function FreeCourseCta({ title }: { title: string }) {
  return (
    <aside className="mt-6 flex flex-col items-start gap-4 rounded-3xl bg-brand-800 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div>
        <p className="text-lg font-extrabold sm:text-xl">{title}</p>
        <p className="mt-1 text-sm leading-7 text-white/80">كورس «من صفر لأول شغل تصميم»: دروس قصيرة بالترتيب، ببلاش.</p>
      </div>
      <Link href="/free" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-brand-700 hover:bg-white/90">
        ابدأ الكورس المجاني
        <IconArrowLeft aria-hidden className="h-4 w-4" />
      </Link>
    </aside>
  );
}
