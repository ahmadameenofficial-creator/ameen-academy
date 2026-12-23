import type { Metadata } from "next";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { FaqSchema } from "@/lib/structured-data";
import { StudentReviews } from "@/components/shared/student-reviews";
import { MentorshipForm } from "./mentorship-form";

export const metadata: Metadata = {
  title: "منتورشيب تصميم جرافيك 1 على 1 مع أحمد أمين",
  description: "متابعة شخصية على شغلك وخطة على قد حالتك. قدّم على استشارة وأحمد أمين هيكلّمك بنفسه.",
  alternates: { canonical: "/mentorship" },
};

const MIRROR = [
  "خدت كورسات كتير، ولسه مش عارف شغلك ناقصه إيه",
  "بتصمم كويس، بس مش عارف تسعّر ولا تتكلم مع عميل",
  "بتبعت شغلك ومحدش بيرد",
];
const STEPS = [
  ["تشخيص", "مكالمة أشوف فيها مستواك وشغلك وإيه اللي موقفك."],
  ["خطة ليك", "خطوات على قد وقتك وهدفك، مش منهج واحد للكل."],
  ["متابعة على شغلك", "تنفّذ، أراجع، تعدّل. لحد ما الفرق يبان."],
];
const FAQS = [
  { q: "المنتورشيب بكام؟", a: "من 2000 لـ6000 جنيه، والرقم بيتحدد بعد المكالمة حسب حالتك." },
  { q: "لازم أكون بعرف أصمم؟", a: "لأ. بنبدأ من مستواك الحالي، حتى لو لسه بتبدأ." },
  { q: "هل بتضمن لي دخل؟", a: "لأ. أضمن إنك تاخد رأي صريح على شغلك وخطة واضحة، والنتيجة على قد تطبيقك." },
];

export const revalidate = 3600;

export default function MentorshipPage() {
  return (
    <>
      <FaqSchema faqs={FAQS} />
      <Navbar />
      <main dir="rtl" className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-10">
        <h1 className="text-3xl font-black leading-snug text-foreground sm:text-4xl">بتتعلّم تصميم بقالك فترة ولسه مفيش عميل؟</h1>
        <p className="mt-4 leading-8 text-muted-foreground">
          منتورشيب 1 على 1 مع أحمد أمين، مصمم جرافيك بخبرة أكتر من 10 سنين ومدير تسويق سابق. بنشخّص الأول، وبعدين نقرر ينفع نشتغل سوا ولا لأ.
        </p>
        <a href="#apply" className="mt-6 inline-block rounded-full bg-brand-700 px-6 py-3 text-sm font-bold text-white">قدّم على استشارة</a>

        <h2 className="mt-12 text-2xl font-extrabold">لو ده إنت</h2>
        <ul className="mt-4 space-y-3">
          {MIRROR.map((item) => (
            <li key={item} className="rounded-2xl border border-border bg-card p-4">{item}</li>
          ))}
        </ul>

        <h2 className="mt-12 text-2xl font-extrabold">هنشتغل إزاي</h2>
        <ol className="mt-4 space-y-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border border-border bg-card p-4">
              <p className="font-bold text-brand-700">{i + 1}. {title}</p>
              <p className="mt-1 text-sm leading-7 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>

        <h2 className="mt-12 text-2xl font-extrabold">مش ليك لو</h2>
        <p className="mt-3 leading-8 text-muted-foreground">مستني فلوس من غير تطبيق، أو مش هتقدر تدي ساعات ثابتة في الأسبوع.</p>

        <StudentReviews className="mt-12" />

        <h2 className="mt-12 text-2xl font-extrabold">أسئلة بتتسأل</h2>
        {FAQS.map((faq) => (
          <div key={faq.q} className="mt-4">
            <h3 className="font-bold">{faq.q}</h3>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">{faq.a}</p>
          </div>
        ))}

        <section id="apply" className="mt-12 scroll-mt-24 rounded-3xl border border-brand-200 bg-brand-50 p-6">
          <h2 className="text-2xl font-extrabold">قدّم على استشارة</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">املا البيانات وأنا هكلّمك.</p>
          <MentorshipForm />
        </section>
      </main>
      <Footer />
    </>
  );
}
