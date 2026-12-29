import type { CampaignContent } from "@/lib/campaign-email";

const SITE = "https://ameen.academy";

/** رسالة واحدة للكتاب والكورس. اسم الكورس جاي من قاعدة البيانات */
export function saleEmail(p: { email: string; book: boolean; course: { title: string; slug: string } | null; hasAccount: boolean }): CampaignContent {
  const { course, hasAccount } = p;
  const gifts = [
    p.book && `- كتاب "صمّم كالمحترفين من الموبايل": مرفق مع الرسالة دي`,
    course && `- كورس "${course.title}": ${hasAccount ? "اتفتح في حسابك" : "هيتفتح أول ما تعمل حسابك"}`,
  ].filter(Boolean);
  const body = [
    "أهلاً بيك،",
    "شكراً لاشتراكك معايا.",
    `${gifts.length > 1 ? "دول ليك:" : "ده ليك:"}\n\n${gifts.join("\n")}`,
    course && !hasAccount && `اعمل حسابك المجاني بنفس الإيميل ده (${p.email})، والكورس هيظهر عندك لوحده.`,
    p.book && "حقوق الكتاب محفوظة لأحمد أمين. النسخة دي ليك إنت بس وعليها إيميلك، فممنوع نشرها أو بيعها أو إعادة إرسالها.",
    "أحمد أمين\nمؤسس أكاديمية أمين",
  ];
  return {
    design: "classic",
    hero: `${SITE}/images/email/${p.book ? "book-red" : "course"}.jpg`,
    subject: p.book ? (course ? "كتابك وكورسك وصلوا" : "كتابك وصل: صمّم كالمحترفين من الموبايل") : "كورسك جاهز",
    preview: course ? course.title : "نسختك الخاصة مرفقة مع الرسالة",
    body: body.filter(Boolean).join("\n\n"),
    buttonText: course ? (hasAccount ? "افتح الكورس" : "اعمل حسابك وابدأ") : "",
    buttonUrl: course ? (hasAccount ? `${SITE}/courses/${course.slug}` : `${SITE}/register`) : "",
  };
}
