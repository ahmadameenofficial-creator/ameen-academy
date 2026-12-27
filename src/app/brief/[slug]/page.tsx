import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import type { BriefType } from "@prisma/client";
import { IconArrowLeft, IconSchool } from "@tabler/icons-react";
import { auth } from "@/auth";
import { getOwnerId } from "@/lib/admin-guard";
import { getAhmedReviews } from "@/lib/brief/ahmed-review";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { BriefDisplay } from "@/components/brief/brief-display";
import { BriefSolveSection, type SubmissionView } from "@/components/brief/brief-solve-section";
import { BriefPrintButton } from "@/components/brief/brief-print-button";
import { alignDiscount } from "@/lib/brief/discount";
import { INDEXABLE_BRIEF } from "@/lib/brief/indexing";
import { BRIEF_TYPE_LABELS } from "@/lib/brief/constants";
import type { GeneratedBrief } from "@/lib/brief/engine";
import { fitTitle } from "@/lib/seo";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const [brief, indexable] = await Promise.all([
    prisma.brief.findUnique({ where: { slug }, select: { title: true, scenario: true, type: true } }),
    prisma.brief.count({ where: { slug, ...INDEXABLE_BRIEF } }),
  ]);

  if (!brief) return { title: "البريف مش موجود" };

  const description = brief.scenario.slice(0, 160);
  return {
    title: fitTitle(`${brief.title} — بريف ${BRIEF_TYPE_LABELS[brief.type]}`),
    description,
    alternates: { canonical: `/brief/${slug}` },
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      type: "article",
      title: brief.title,
      description,
      url: `/brief/${slug}`,
      siteName: "أكاديمية أمين",
    },
  };
}

export default async function BriefDetailPage({ params }: Props) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);

  const brief = await prisma.brief.findUnique({
    where: { slug },
    include: {
      submissions: {
        where: { status: "PUBLISHED" },
        orderBy: [{ votesCount: "desc" }, { createdAt: "desc" }],
        include: { user: { select: { id: true, name: true, image: true } } },
      },
    },
  });

  if (!brief || !brief.isPublished) notFound();

  // عدّاد المشاهدات — لا يوقف الصفحة لو فشل
  prisma.brief
    .update({ where: { id: brief.id }, data: { viewsCount: { increment: 1 } } })
    .catch(() => {});

  const session = await auth();
  const userId = session?.user?.id;

  // أصوات المستخدم الحالي على حلول هذا البريف
  let votedIds = new Set<string>();
  if (userId && brief.submissions.length > 0) {
    const votes = await prisma.briefVote.findMany({
      where: {
        userId,
        submissionId: { in: brief.submissions.map((s) => s.id) },
      },
      select: { submissionId: true },
    });
    votedIds = new Set(votes.map((v) => v.submissionId));
  }

  const generated: GeneratedBrief = {
    type: brief.type,
    level: brief.level,
    source: brief.source,
    clientName: brief.clientName,
    clientBusiness: brief.clientBusiness,
    businessCategory: brief.businessCategory,
    title: brief.title,
    scenario: brief.scenario,
    audience: brief.audience,
    brandTone: brief.brandTone,
    constraints: brief.constraints as GeneratedBrief["constraints"],
    deliverables: brief.deliverables as GeneratedBrief["deliverables"],
    details: alignDiscount((brief.details ?? {
      goal: "",
      keyMessage: "",
      mustInclude: [],
      moodKeywords: [],
      dos: [],
      donts: [],
    }) as unknown as GeneratedBrief["details"]),
  };

  const [reviews, ownerId, related] = await Promise.all([
    getAhmedReviews(brief.submissions),
    getOwnerId(),
    getRelatedBriefs(brief.type, brief.createdAt),
  ]);
  const submissions: SubmissionView[] = brief.submissions.map((s) => ({
    id: s.id,
    imageUrl: s.imageUrl,
    note: s.note,
    votesCount: s.votesCount,
    hasVoted: votedIds.has(s.id),
    createdAt: s.createdAt.toISOString(),
    aiScore: s.aiScore,
    aiFeedback: (s.aiFeedback as SubmissionView["aiFeedback"]) ?? null,
    expertFeedback: s.expertFeedback,
    ahmed: reviews.get(s.id)?.state ?? null,
    canAskAhmed: s.userId === userId && userId !== ownerId,
    user: { id: s.user.id, name: s.user.name, image: s.user.image },
  }));

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
        {/* شريط: البريف محفوظ + تحميل PDF */}
        <div className="no-print mb-5 flex flex-col items-start justify-between gap-3 rounded-xl border border-border bg-muted/40 p-4 sm:flex-row sm:items-center">
          <p className="text-sm text-muted-foreground">
            البريف ده محفوظ وليه صفحة دايمة — تقدر ترجعله في أي وقت من{" "}
            <span className="font-medium text-foreground">«بريفاتي»</span>، أو تحمّله PDF وتشتغل عليه.
          </p>
          <BriefPrintButton className="no-print shrink-0" />
        </div>

        <BriefDisplay brief={generated} titleAs="h1" />

        {/* CTA الأكاديمية — ذكي حسب نوع البريف */}
        <AcademyCta type={brief.type} />

        <div className="mt-10">
          <BriefSolveSection briefId={brief.id} submissions={submissions} />
        </div>

        {related.length > 0 && (
          <nav aria-label="بريفات تانية" className="no-print mt-10">
            <h2 className="mb-3 text-lg font-bold text-foreground">بريفات تانية تتدرّب عليها</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {related.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/brief/${encodeURIComponent(item.slug)}`}
                    prefetch={false}
                    className="block h-full rounded-xl border border-border bg-card p-4 text-sm font-semibold text-foreground transition-colors hover:border-brand-300"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </main>
      <Footer />
    </>
  );
}

/** 4 بريفات أقدم من نفس النوع (ولو خلصوا نلف على الأحدث)، عشان كل بريف يبقى ليه لينك */
async function getRelatedBriefs(type: BriefType, createdAt: Date) {
  const find = (range: { lt: Date } | { gt: Date }, take: number) =>
    prisma.brief.findMany({
      where: { AND: [INDEXABLE_BRIEF, { type, createdAt: range }] },
      orderBy: { createdAt: "desc" },
      take,
      select: { slug: true, title: true },
    });
  const older = await find({ lt: createdAt }, 4);
  return older.length < 4 ? [...older, ...(await find({ gt: createdAt }, 4 - older.length))] : older;
}

// نص CTA حسب نوع البريف — يربط المصمم بكورسات الأكاديمية
const CTA_BY_TYPE: Record<BriefType, { title: string; desc: string }> = {
  LOGO: {
    title: "عايز تتعلّم تصمّم لوجو زي المحترفين؟",
    desc: "اتعلّم أصول تصميم الشعارات، التسعير، والتعامل مع العميل في كورس أكاديمية أمين المجاني.",
  },
  SOCIAL_POST: {
    title: "عايز محتوى السوشيال بتاعك يبيع فعلاً؟",
    desc: "اتعلّم الكتابة الإعلانية والتصميم اللي بيوقف الـ scroll في كورس أكاديمية أمين المجاني.",
  },
  BRAND_IDENTITY: {
    title: "عايز تبني هويات بصرية كاملة وتتقاضى عليها صح؟",
    desc: "اتعلّم بناء الهوية من الاستراتيجية للتنفيذ والتسعير في كورس أكاديمية أمين المجاني.",
  },
};

function AcademyCta({ type }: { type: BriefType }) {
  const cta = CTA_BY_TYPE[type];
  return (
    <div className="no-print mt-10 overflow-hidden rounded-2xl bg-gradient-to-l from-brand-700 to-brand-500 p-6 text-white sm:p-8">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <IconSchool size={28} stroke={1.5} className="mt-0.5 shrink-0" />
          <div>
            <h3 className="text-lg font-bold">{cta.title}</h3>
            <p className="mt-1 text-sm text-white/90">{cta.desc}</p>
          </div>
        </div>
        <Link
          href="/free"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-700 transition-colors hover:bg-white/90"
        >
          ابدأ الكورس المجاني
          <IconArrowLeft size={18} />
        </Link>
      </div>
    </div>
  );
}
