import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { IconArticle, IconArrowLeft, IconClock, IconSparkles } from "@tabler/icons-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { BreadcrumbSchema } from "@/lib/structured-data";
import { SITE_CONFIG } from "@/lib/constants";
import { FreeCourseCta } from "@/components/blog/free-course-cta";
import { BLOG_TOPICS } from "@/lib/blog-topics";
import { getBlogFeedPage } from "@/lib/db/blog-feed.db";

type Query = { topic?: string | string[]; after?: string | string[] };

function readQuery(query: Query) {
  const topic = BLOG_TOPICS.find(({ key }) => key === query.topic);
  const cursor = typeof query.after === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(query.after) ? query.after : null;
  return { topic: topic?.key ?? "", label: topic?.label, cursor };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Query> }): Promise<Metadata> {
  const { topic, label, cursor } = readQuery(await searchParams);
  const base = label ? `مقالات ${label}` : "اتعلم جرافيك من الصفر | مدونة التصميم والذكاء الاصطناعي";
  return {
    title: cursor ? `${label ? base : "مدونة التصميم"} — مقالات أقدم` : base,
    description: "دليلك تتعلم تصميم جرافيك وتبدأ تشتغل: مقالات عملية بالعربي وكورس مجاني من الصفر.",
    alternates: { canonical: feedUrl(topic, cursor ?? undefined), types: { "application/rss+xml": "/blog/rss.xml" } },
    openGraph: {
      title: "مدونة أكاديمية أمين",
      description: "تحديثات الأدوات وتجارب تصميم تقدر تطبقها.",
      type: "website",
      images: ["/opengraph-image.png"],
    },
  };
}

function feedUrl(topic: string, after?: string) {
  const params = new URLSearchParams();
  if (topic) params.set("topic", topic);
  if (after) params.set("after", after);
  return params.size ? "/blog?" + params : "/blog";
}

const dateFormat = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Cairo" });

export default async function BlogPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { topic, cursor } = readQuery(await searchParams);
  const { posts, next, invalidCursor } = await getBlogFeedPage(topic, cursor);

  return (
    <>
      <BreadcrumbSchema items={[{ name: "الرئيسية", url: SITE_CONFIG.url }, { name: "المدونة", url: SITE_CONFIG.url + "/blog" }]} />
      <Navbar />
      <main dir="rtl" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <header className="overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-bl from-brand-50 via-card to-card p-6 sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-800">
            <IconSparkles aria-hidden className="h-4 w-4" />
            مجلة أكاديمية أمين
          </span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-foreground sm:text-5xl">اتعلم جرافيك واشتغل بيه</h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
            مقالات عملية عن التصميم والشغل الحر وأدوات الـAI. ولو لسه بتبدأ، ابدأ من الكورس المجاني.
          </p>
        </header>

        {!topic && !cursor ? <FreeCourseCta title="تايه ومش عارف تبدأ منين؟" /> : null}

        <nav aria-label="موضوعات المدونة" className="mt-6 flex gap-2 overflow-x-auto pb-3">
          {[{ key: "", label: "الكل" }, ...BLOG_TOPICS].map(({ key, label }) => (
            <Link
              key={key}
              href={feedUrl(key)}
              prefetch={false}
              aria-current={key === topic ? "page" : undefined}
              className={"flex shrink-0 items-center rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-brand-500 " + (key === topic ? "border-brand-700 bg-brand-700 text-white" : "border-border bg-card text-foreground hover:border-brand-300")}
            >
              {label}
            </Link>
          ))}
        </nav>

        {posts.length ? (
          <section id="articles" aria-label="المقالات" className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post, index) => (
              <article key={post.id} className="h-full overflow-hidden rounded-3xl border border-border bg-card">
                <Link href={"/blog/" + encodeURIComponent(post.slug)} className="group flex h-full flex-col focus-visible:outline focus-visible:outline-brand-500" prefetch={false}>
                  <div className="relative aspect-[3/2] overflow-hidden bg-brand-50">
                    {post.thumbnail ? (
                      <Image
                        src={post.thumbnail}
                        alt=""
                        fill
                        priority={index === 0 && !cursor}
                        sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 384px"
                        className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-gradient-to-br from-brand-100 to-brand-50 text-brand-500">
                        <IconArticle aria-hidden className="h-12 w-12" />
                      </div>
                    )}
                    {post.isFeatured ? <span className="absolute right-3 top-3 rounded-full bg-brand-800 px-3 py-1 text-xs font-bold text-white">مختار</span> : null}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <span className="mb-2 w-fit rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800">{post.category === "AI" ? "ذكاء اصطناعي" : post.category}</span>
                    <h2 className="text-lg font-extrabold leading-7 text-foreground group-hover:text-brand-700">{post.title}</h2>
                    {post.excerpt ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{post.excerpt}</p> : null}
                    <div className="mt-auto pt-5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                        <span>{post.author.name}</span>
                        {post.publishedAt ? <time dateTime={post.publishedAt}>{dateFormat.format(new Date(post.publishedAt))}</time> : null}
                        {post.readingTime ? <span className="inline-flex items-center gap-1"><IconClock aria-hidden className="h-3.5 w-3.5" />{post.readingTime} د</span> : null}
                      </div>
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </section>
        ) : (
          <div className="mt-5 rounded-3xl border border-dashed border-border px-6 py-14 text-center">
            <IconArticle aria-hidden className="mx-auto mb-3 h-8 w-8 text-brand-500" />
            <p className="font-bold">{invalidCursor || cursor ? "مفيش مقالات تانية على الصفحة دي" : "لسه مفيش مقالات هنا"}</p>
            {cursor || topic ? <Link href={feedUrl(invalidCursor ? topic : "")} className="mt-2 inline-block underline">ارجع للمقالات</Link> : null}
          </div>
        )}

        {next || cursor ? (
          <nav aria-label="صفحات المقالات" className="mt-8 flex justify-center gap-3">
            {cursor ? <Link href={feedUrl(topic)} prefetch={false} className="rounded-full border px-5 py-3 text-sm font-semibold">أحدث المقالات</Link> : null}
            {next ? <Link href={feedUrl(topic, next) + "#articles"} prefetch={false} className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-5 py-3 text-sm font-bold text-white">مقالات أقدم <IconArrowLeft aria-hidden className="h-4 w-4" /></Link> : null}
          </nav>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
