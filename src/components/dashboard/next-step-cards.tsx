import Link from "next/link";
import type { BriefType } from "@prisma/client";

const TASKS: { type: BriefType; title: string; text: string }[] = [
  { type: "LOGO", title: "صمّم لوجو لعميل", text: "اقرا البريف واسأل: العميل ده عايز إيه فعلاً؟ وابدأ بالقلم والورقة." },
  { type: "SOCIAL_POST", title: "صمّم بوست سوشيال", text: "طبّق الألوان وترتيب العين: عنصر واحد كبير، والباقي بيخدمه." },
  { type: "SOCIAL_POST", title: "اعمل حملة بالـAI", text: "خد بريف جديد، وطلّع الصور بالـAI، وظبط الكلام العربي بإيدك." },
  { type: "BRAND_IDENTITY", title: "اعمل هوية كاملة وسعّرها", text: "ده أقوى مشروع في البورتفوليو. اكتب كمان كنت هتطلب فيه كام." },
];

/** واجب بعد كل مجموعة دروس: الطالب يخرج من الكورس بشغل يعرضه */
export function ModuleTask({ index, title }: { index: number; title: string }) {
  const task = TASKS[index % TASKS.length];
  return (
    <section className="rounded-2xl border border-brand-200 bg-brand-50/60 p-4 md:p-5">
      <p className="text-xs font-medium text-brand-700">خلصت مجموعة «{title}»</p>
      <h2 className="mt-1 font-bold text-foreground">التطبيق: {task.title}</h2>
      <p className="mt-1 text-sm leading-7 text-muted-foreground">{task.text} ارفعه بعدها وخد رأينا فيه.</p>
      <Link href={`/brief/generate?type=${task.type}`} className="mt-3 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-700">
        هات البريف
      </Link>
    </section>
  );
}

export function MentorshipCard({ compact = false }: { compact?: boolean }) {
  return (
    <section className={`rounded-2xl border border-border bg-card ${compact ? "p-3 text-xs" : "p-4 md:p-5"}`}>
      <h2 className="font-bold text-foreground">عايز حد يمشي معاك في شغلك؟</h2>
      <p className="mt-1 leading-7 text-muted-foreground">منتورشيب 1 على 1 مع أحمد أمين: يراجع شغلك ويحطلك خطة. من 2000 لـ6000 جنيه حسب حالتك.</p>
      <Link href="/mentorship" className="mt-2 inline-block font-bold text-brand-700 hover:underline">اعرف التفاصيل</Link>
    </section>
  );
}
