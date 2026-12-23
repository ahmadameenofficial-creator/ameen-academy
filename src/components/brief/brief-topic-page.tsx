import Link from "next/link";
import { IconArrowLeft, IconWand } from "@tabler/icons-react";
import type { BriefType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Button } from "@/components/ui/button";
import { BRIEF_LEVEL_LABELS } from "@/lib/brief/constants";
import { INDEXABLE_BRIEF } from "@/lib/brief/indexing";
import { SITE_CONFIG } from "@/lib/constants";
import { BreadcrumbSchema, FaqSchema } from "@/lib/structured-data";

export interface BriefTopic {
  type: BriefType;
  path: string;
  name: string;
  h1: string;
  /** إجابة مباشرة في أول الصفحة، هي اللي جوجل والـ AI بيقتبسوها */
  answer: string;
  parts: [string, string][];
  example: [string, string][];
  steps: [string, string][];
  mistakes: string[];
  faqs: { q: string; a: string }[];
}

const OTHERS = [
  ["/brief/logo", "بريف لوجو"],
  ["/brief/social-media", "بريف سوشيال ميديا"],
  ["/brief/brand-identity", "بريف هوية بصرية"],
];

export async function BriefTopicPage({ topic }: { topic: BriefTopic }) {
  const briefs = await prisma.brief.findMany({
    where: { ...INDEXABLE_BRIEF, type: topic.type },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { slug: true, title: true, level: true, clientBusiness: true },
  });

  return (
    <>
      <FaqSchema faqs={topic.faqs} />
      <BreadcrumbSchema
        items={[
          { name: "الرئيسية", url: SITE_CONFIG.url },
          { name: "البريف", url: `${SITE_CONFIG.url}/brief` },
          { name: topic.name, url: `${SITE_CONFIG.url}${topic.path}` },
        ]}
      />
      <Navbar />
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-14">
        <nav aria-label="مسار الصفحة" className="text-sm text-muted-foreground">
          <Link href="/brief" className="hover:text-brand-600">البريف</Link> / {topic.name}
        </nav>
        <h1 className="mt-3 text-balance text-3xl font-bold leading-snug text-foreground sm:text-4xl">{topic.h1}</h1>
        <p className="mt-4 text-lg leading-8 text-muted-foreground">{topic.answer}</p>
        <Button asChild variant="gradient" size="lg" className="mt-6 w-full sm:w-auto">
          <Link href={`/brief/generate?type=${topic.type}`}><IconWand size={20} /> ولّد {topic.name} دلوقتي</Link>
        </Button>

        <h2 className="mt-12 text-2xl font-bold">{topic.name} بيتكتب فيه إيه؟</h2>
        <dl className="mt-4 divide-y divide-border border-y border-border">
          {topic.parts.map(([term, text]) => (
            <div key={term} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
              <dt className="font-bold text-foreground">{term}</dt>
              <dd className="leading-7 text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-12 text-2xl font-bold">نموذج {topic.name} جاهز</h2>
        <p className="mt-2 text-sm text-muted-foreground">عميل افتراضي للتدريب. انسخه واشتغل عليه.</p>
        <dl className="mt-4 space-y-3 rounded-2xl border border-brand-200 bg-brand-50/50 p-5">
          {topic.example.map(([term, text]) => (
            <div key={term}>
              <dt className="inline font-bold text-foreground">{term}: </dt>
              <dd className="inline leading-8 text-foreground/80">{text}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-12 text-2xl font-bold">إزاي تحل {topic.name} خطوة بخطوة؟</h2>
        <ol className="mt-4 list-decimal space-y-3 pr-6 leading-8 text-muted-foreground marker:font-bold marker:text-brand-600">
          {topic.steps.map(([title, text]) => (
            <li key={title}><strong className="text-foreground">{title}.</strong> {text}</li>
          ))}
        </ol>

        <h2 className="mt-12 text-2xl font-bold">غلطات بتضيّع الشغل</h2>
        <ul className="mt-4 list-disc space-y-2 pr-6 leading-8 text-muted-foreground">
          {topic.mistakes.map((m) => <li key={m}>{m}</li>)}
        </ul>

        {briefs.length > 0 && (
          <>
            <h2 className="mt-12 text-2xl font-bold">بريفات تتدرّب عليها</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {briefs.map((b) => (
                <li key={b.slug}>
                  <Link href={`/brief/${b.slug}`} className="block h-full rounded-xl border border-border p-4 transition-colors hover:border-brand-300">
                    <span className="font-bold text-foreground">{b.title}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">{b.clientBusiness} · {BRIEF_LEVEL_LABELS[b.level]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="mt-12 text-2xl font-bold">أسئلة بتتسأل</h2>
        {topic.faqs.map((faq) => (
          <div key={faq.q} className="mt-5">
            <h3 className="font-bold text-foreground">{faq.q}</h3>
            <p className="mt-1 leading-8 text-muted-foreground">{faq.a}</p>
          </div>
        ))}

        <section className="mt-12 rounded-2xl border border-border bg-muted/40 p-5">
          <h2 className="text-lg font-bold">كمّل من هنا</h2>
          <ul className="mt-3 space-y-2 text-brand-700">
            {OTHERS.filter(([href]) => href !== topic.path).map(([href, label]) => (
              <li key={href}><Link href={href} className="hover:underline">{label}</Link></li>
            ))}
            <li><Link href="/brief/gallery" className="hover:underline">شوف أعمال الطلبة على البريفات</Link></li>
            <li>
              <Link href="/free" className="inline-flex items-center gap-1 hover:underline">لسه بتبدأ؟ خد كورس التصميم المجاني <IconArrowLeft size={16} /></Link>
            </li>
          </ul>
        </section>
      </main>
      <Footer />
    </>
  );
}
