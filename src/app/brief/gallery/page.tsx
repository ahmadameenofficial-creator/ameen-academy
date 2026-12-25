import { canResizeImage } from "@/lib/work-image";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { IconHeart, IconPhoto } from "@tabler/icons-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { BRIEF_TYPE_LABELS } from "@/lib/brief/constants";
import { getOwnerId } from "@/lib/admin-guard";
import { getAhmedReviews } from "@/lib/brief/ahmed-review";
import { countWorkComments } from "@/lib/brief/work-comments";
import { AhmedStamp, AskAhmed } from "@/components/brief/ahmed-review";
import { ManageWork } from "@/components/brief/manage-work";
import { WorkCardActions } from "@/components/brief/work-card-actions";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "معرض أعمال الطلبة: تصميمات لوجو وسوشيال وهوية",
  description: "شوف تصميمات المصممين المنشورة وحلولهم لنفس البريف.",
  alternates: { canonical: "/brief/gallery" },
};
const perPage = 12;
const types = ["LOGO", "SOCIAL_POST", "BRAND_IDENTITY"] as const;
const filters = [{ label: "الكل", value: "" }, ...types.map(value => ({ value, label: BRIEF_TYPE_LABELS[value] }))];
const href = ({ type, mine, after }: { type?: string; mine?: boolean; after?: string }) => {
  const query = new URLSearchParams();
  if (mine) query.set("mine", "1");
  if (type) query.set("type", type);
  if (after) query.set("after", after);
  return "/brief/gallery" + (query.size ? "?" + query.toString() : "");
};

export default async function Gallery({ searchParams }: {
  searchParams: Promise<{ type?: string | string[]; mine?: string | string[]; after?: string | string[] }>;
}) {
  const [query, session] = await Promise.all([searchParams, auth()]);
  const userId = session?.user?.id;
  const mine = Boolean(userId) && query.mine === "1";
  const selectedType = types.find(t => t === query.type);
  const visible: Prisma.BriefSubmissionWhereInput = {
    status: "PUBLISHED",
    ...(mine ? { userId } : {}),
    brief: { isPublished: true, ...(selectedType ? { type: selectedType } : {}) },
  };
  const cursor = typeof query.after === "string" && /^[a-z0-9]{12,35}$/i.test(query.after)
    ? await prisma.briefSubmission.findFirst({ where: { ...visible, id: query.after }, select: { id: true, createdAt: true } })
    : null;
  const results = await prisma.briefSubmission.findMany({
    where: { ...visible, ...(cursor ? { OR: [
      { createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ] } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: perPage + 1,
    select: {
      id: true, imageUrl: true, thumbnailUrl: true, votesCount: true, note: true, userId: true,
      user: { select: { name: true } },
      brief: { select: { title: true, type: true } },
    },
  });
  const cards = results.slice(0, perPage);
  const [comments, reviews, ownerId] = await Promise.all([countWorkComments(cards.map(c => c.id)), getAhmedReviews(cards), getOwnerId()]);
  return <>
    <Navbar />
    <main dir="rtl" className="mx-auto min-h-[60vh] max-w-6xl px-4 py-10">
      <p className="font-semibold text-brand-600">منصة البريف / المعرض</p>
      <h1 className="mt-2 text-3xl font-bold sm:text-5xl">أعمال الطلبة</h1>
      <p className="mt-3 text-muted-foreground">نفس التحدي، أكتر من طريقة للحل. افتح أي تصميم وشوف البريف اللي اتعمل عشانه.</p>
      <nav aria-label="فلترة الأعمال" className="my-7 flex flex-wrap gap-2">
        {[...filters.map(f => ({ ...f, mine: false })), ...(userId ? [{ label: "أعمالي", value: "", mine: true }] : [])].map(f => {
          const active = mine ? f.mine : !f.mine && f.value === (selectedType ?? "");
          return <Link key={f.label} href={href({ type: f.value, mine: f.mine })} aria-current={active ? "page" : undefined} prefetch={false}
            className={active ? "rounded-full bg-foreground px-4 py-2 text-sm text-background" :
               "rounded-full border px-4 py-2 text-sm hover:bg-muted"}>{f.label}</Link>;
        })}
      </nav>
      {cards.length ? <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c, i) => <article key={c.id} className="relative overflow-hidden rounded-2xl border bg-background">
            {(c.userId === userId || session?.user?.role === "ADMIN") && <ManageWork work={c} />}
            <Link href={"/brief/submissions/" + c.id} prefetch={false} className="group block">
              <div className="relative aspect-[4/5] bg-muted">
                <Image src={c.thumbnailUrl || c.imageUrl} alt={"تصميم " + (c.user.name || "طالب") + " لبريف " + c.brief.title}
                  fill unoptimized={!canResizeImage(c.thumbnailUrl || c.imageUrl)} priority={i === 0} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-contain" />
                {reviews.get(c.id)?.state === "done" && <AhmedStamp className="absolute bottom-3 right-3" />}
              </div>
              <div className="space-y-1 p-4">
                <div className="flex justify-between gap-3"><h2 className="line-clamp-1 font-semibold group-hover:text-brand-600">{c.brief.title}</h2>
                  <span className="flex items-center gap-1 text-sm" aria-label={c.votesCount + " صوت"}><IconHeart size={16} aria-hidden />{c.votesCount}</span>
                </div>
                <p className="text-sm text-muted-foreground">{c.user.name || "طالب"} · {BRIEF_TYPE_LABELS[c.brief.type]}</p>
              </div>
            </Link>
            <WorkCardActions workId={c.id} imageUrl={c.thumbnailUrl || c.imageUrl} authorId={c.userId} isMine={c.userId === userId} comments={comments.get(c.id) ?? 0}
              title={"تصميم " + (c.user.name || "طالب") + " لبريف " + c.brief.title} />
            {c.userId === userId && userId !== ownerId && reviews.get(c.id)?.state !== "done" && <div className="px-3 pb-3"><AskAhmed workId={c.id} asked={reviews.has(c.id)} /></div>}
          </article>)}
        </div>
        {results.length > perPage && <Link className="mt-8 inline-flex rounded-full border px-5 py-2" rel="next"
          href={href({ type: selectedType, mine, after: cards[perPage - 1].id })} prefetch={false}>أعمال أقدم</Link>}
      </> : <div className="rounded-2xl border p-8 text-center text-muted-foreground">
        <IconPhoto className="mx-auto mb-3" aria-hidden /><p>{mine ? "لسه مرفعتش أي عمل." : "لسه مفيش أعمال منشورة هنا."}</p>
        <Link href="/brief/generate" className="mt-3 inline-block font-semibold text-brand-600">ابدأ ببريف</Link>
      </div>}
    </main>
    <Footer />
  </>;
}
