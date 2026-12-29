import type { CampaignContent } from "@/lib/campaign-email";

export interface EmailTemplate {
  id: string;
  name: string;
  content: CampaignContent;
}

const site = "https://ameen.academy";

/** القوالب الجاهزة. اللي بين [أقواس] مكان تكمّله بإيدك قبل الإرسال */
export const BUILT_IN_TEMPLATES: EmailTemplate[] = [
  {
    id: "free-course",
    name: "الكورس المجاني",
    content: {
      design: "classic",
      hero: `${site}/images/email/course.jpg`,
      subject: "33 درس تصميم ببلاش: من الصفر لأول عميل",
      preview: "أساسيات التصميم، أدوات الـAI، والتسعير. بالعربي وخطوة بخطوة.",
      body: `أهلاً بيك،

كتير بيتعلموا برامج التصميم، وبعدها يقفوا عند نفس السؤال: إزاي حد يدفعلي مقابل شغلي؟

عشان السؤال ده عملت كورس "مصمم يكسب". 33 درس قصير، مجاني بالكامل، وبيمشي معاك بالترتيب:

- تفهم العميل وتفكر زي مصمم محترف
- تتعلم أساسيات التصميم وطريقة الشغل الصح
- تستخدم أدوات الـAI في شغل حقيقي
- تسعّر شغلك وتجيب أول عميل

مش محتاج خبرة قبل كده. ابدأ بالدرس الأول النهارده، وكمّل على مهلك.

أحمد أمين
مؤسس أكاديمية أمين`,
      buttonText: "ابدأ الدرس الأول",
      buttonUrl: `${site}/courses/free-design-roadmap-2026`,
    },
  },
  {
    id: "book",
    name: "كتاب وكورس هدية",
    content: {
      design: "classic",
      hero: `${site}/images/email/book-red.jpg`,
      protect: true,
      subject: "كتابك وصل: صمّم كالمحترفين من الموبايل",
      preview: "ومعاه كورس مجاني من 33 درس",
      body: `أهلاً بيك،

شكراً لاشتراكك معايا. مع الرسالة دي هديتين:

- كتاب "صمّم كالمحترفين من الموبايل": 113 صفحة عن تصميم إعلانات السوشيال
- كورس "مصمم يكسب": 33 درس من الصفر لأول عميل

الكتاب مرفق مع الرسالة. ابدأ بيه، وبعدها افتح أول درس وطبّق اللي قريته على كانفا.

حقوق الكتاب محفوظة لأحمد أمين. النسخة دي ليك إنت بس وعليها إيميلك، فممنوع نشرها أو بيعها أو إعادة إرسالها.

أحمد أمين
مؤسس أكاديمية أمين`,
      buttonText: "افتح الكورس المجاني",
      buttonUrl: `${site}/courses/free-design-roadmap-2026`,
    },
  },
  {
    id: "article",
    name: "مقال جديد",
    content: {
      design: "classic",
      hero: `${site}/images/email/article.jpg`,
      subject: "[عنوان المقال]",
      preview: "[جملة واحدة: القارئ هيطلع بإيه]",
      body: `أهلاً بيك،

كتبت مقال جديد عن [الموضوع]، لأن السؤال ده بيتكرر عليّا كتير.

لو عندك سؤال بعد ما تقراه، اكتبه في التعليقات تحت المقال.

أحمد أمين`,
      buttonText: "",
      buttonUrl: "",
    },
  },
  {
    id: "brief",
    name: "بريف للتدريب",
    content: {
      design: "classic",
      hero: `${site}/images/email/brief.jpg`,
      subject: "بريف جديد مستني تصميمك",
      preview: "عميل افتراضي، وطلب واضح، وشغل يدخل البورتفوليو",
      body: `أهلاً بيك،

الفرجة لوحدها مش بتعمل مصمم. خد بريف واحد الأسبوع ده ونفّذه للآخر:

- اقرا طلب العميل كويس
- صمّم من غير ما تفتح شغل حد
- ارفع الحل وشوف حلول غيرك

أحمد أمين`,
      buttonText: "افتح البريفات",
      buttonUrl: `${site}/brief`,
    },
  },
  {
    id: "library",
    name: "المكتبة",
    content: {
      design: "classic",
      hero: `${site}/images/email/library.jpg`,
      subject: "كتب وملفات للمصممين في مكان واحد",
      preview: "ادخل المكتبة واختار اللي يفيدك",
      body: `أهلاً بيك،

جمعت في مكتبة الأكاديمية مراجع بنصح بيها أي مصمم.

ابدأ بحاجة واحدة بس، وطبّقها في أول شغل ييجي بعدها.

أحمد أمين`,
      buttonText: "افتح المكتبة",
      buttonUrl: `${site}/library`,
    },
  },
  {
    id: "file",
    name: "إرسال ملف",
    content: {
      design: "letter",
      subject: "الملف اللي وعدتك بيه",
      preview: "",
      body: `أهلاً [الاسم]،

بعتلك مع الرسالة دي [اسم الملف].

افتحه، ولو في حاجة مش واضحة كلمني.

أحمد أمين
مؤسس أكاديمية أمين`,
      buttonText: "",
      buttonUrl: "",
    },
  },
  {
    id: "personal",
    name: "رسالة شخصية",
    content: {
      design: "letter",
      subject: "رسالة من أحمد أمين",
      preview: "",
      body: `أهلاً [الاسم]،

[اكتب رسالتك هنا]

أحمد أمين
مؤسس أكاديمية أمين`,
      buttonText: "",
      buttonUrl: "",
    },
  },
];

/** حاجة ناقصة ([كلام] أو الكتاب مش مرفوع) — بنوقف الإرسال عشان متوصلش لحد */
export function unfinished(c: CampaignContent) {
  if (c.protect && !c.files?.some((f) => /\.pdf$/i.test(f.name))) return "ارفع الكتاب PDF في المرفقات";
  return `${c.subject}\n${c.preview}\n${c.body}`.match(/\[[^\]\n]+\]/)?.[0] ?? null;
}
