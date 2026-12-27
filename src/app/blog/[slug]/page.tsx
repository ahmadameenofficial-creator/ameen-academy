import { FreeCourseCta } from "@/components/blog/free-course-cta";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Badge } from "@/components/ui/badge";
import { BreadcrumbSchema, FaqSchema, PERSON_ID } from "@/lib/structured-data";
import { renderContent } from "@/lib/blog-render";
import { articleFaqs, articleHeadings } from "@/lib/blog-seo";
import { SITE_CONFIG } from "@/lib/constants";
import { fitTitle } from "@/lib/seo";
import { ReadingProgress } from "@/components/blog/reading-progress";
import { ShareButtons } from "@/components/blog/share-buttons";
import { LikeButton } from "@/components/blog/like-button";
import { CommentsSection } from "@/components/blog/comments-section";
import {
  IconClock,
  IconCalendar,
  IconEye,
  IconUser,
  IconArrowRight,
  IconArrowLeft,
  IconArticle,
} from "@tabler/icons-react";

export const revalidate = 60;

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const post = await prisma.blogPost.findUnique({
    where: { slug, isPublished: true },
    select: {
      title: true,
      excerpt: true,
      thumbnail: true,
      category: true,
      tags: true,
      author: { select: { name: true } },
      publishedAt: true,
      updatedAt: true,
    },
  });

  if (!post) return { title: "مقال مش موجود" };

  const articlePath = `/blog/${encodeURIComponent(slug)}`;
  const image = absoluteArticleImage(post.thumbnail);
  return {
    title: fitTitle(post.title),
    description: post.excerpt || post.title,
    alternates: { canonical: articlePath },
    keywords: post.tags,
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt || post.title,
      url: articlePath,
      siteName: "أكاديمية أمين",
      locale: "ar_EG",
      images: image ? [{ url: image, alt: post.title }] : undefined,
      authors: [post.author.name],
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt?.toISOString(),
      section: post.category,
      tags: post.tags,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt || post.title,
      images: image ? [image] : undefined,
    },
  };
}

function absoluteArticleImage(thumbnail: string | null): string | undefined {
  if (!thumbnail?.trim()) return undefined;
  try {
    const url = new URL(thumbnail, SITE_CONFIG.url);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function ArticleSchema({
  post,
  slug,
}: {
  post: {
    title: string;
    excerpt: string | null;
    content: string;
    thumbnail: string | null;
    publishedAt: Date | null;
    updatedAt: Date;
    readingTime: number;
    author: { name: string; image: string | null };
  };
  slug: string;
}) {
  const url = new URL(`/blog/${encodeURIComponent(slug)}`, SITE_CONFIG.url).href;
  const image = absoluteArticleImage(post.thumbnail);
  const data = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt || post.title,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished: post.publishedAt?.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    author: /^(أحمد|احمد) (أمين|امين)$|^Ah?[mh]+[ea]d Ameen$/i.test(post.author.name.trim())
      ? { "@type": "Person", "@id": PERSON_ID, name: "أحمد أمين", url: `${SITE_CONFIG.url}/about` }
      : { "@type": "Person", name: post.author.name },
    publisher: {
      "@type": "EducationalOrganization",
      name: "أكاديمية أمين",
      url: SITE_CONFIG.url,
      logo: { "@type": "ImageObject", url: `${SITE_CONFIG.url}/images/icon-512.png` },
    },
    inLanguage: "ar",
    wordCount: post.content.split(/\s+/).length,
    timeRequired: `PT${post.readingTime}M`,
    ...(image ? { image: { "@type": "ImageObject", url: image } } : {}),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export default async function BlogPostPage({ params }: Props) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);

  const post = await prisma.blogPost.findUnique({
    where: { slug, isPublished: true },
    include: { author: { select: { name: true, image: true } } },
  });

  if (!post) notFound();

  // Prisma's @updatedAt changes even for a view counter write.
  // Keep dateModified and sitemap lastmod tied to editorial changes only.
  await prisma.$executeRaw`
    UPDATE "BlogPost"
    SET "viewsCount" = "viewsCount" + 1
    WHERE id = ${post.id}
  `;

  const relatedPosts = await prisma.blogPost.findMany({
    where: {
      isPublished: true,
      category: post.category,
      id: { not: post.id },
    },
    take: 3,
    orderBy: { publishedAt: "desc" },
    select: { slug: true, title: true, thumbnail: true, readingTime: true, excerpt: true },
  });

  const publishDate = post.publishedAt
    ? new Intl.DateTimeFormat("ar-EG", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(post.publishedAt)
    : "";

  const headings = articleHeadings(post.content);
  const faqs = articleFaqs(post.content);

  return (
    <>
      <ArticleSchema post={post} slug={slug} />
      {faqs.length > 0 && <FaqSchema faqs={faqs} />}
      <BreadcrumbSchema
        items={[
          { name: "الرئيسية", url: SITE_CONFIG.url },
          { name: "المدونة", url: `${SITE_CONFIG.url}/blog` },
          { name: post.title, url: `${SITE_CONFIG.url}/blog/${slug}` },
        ]}
      />
      <ReadingProgress />
      <Navbar />
      <main className="flex-1">
        {/* Hero */}
        <section className="bg-gradient-to-b from-brand-50 to-background py-10 md:py-16">
          <div className="container mx-auto px-4 max-w-3xl">
            <div className="flex items-center gap-2 mb-5">
              <Link
                href="/blog"
                className="text-sm text-brand-600 hover:underline flex items-center gap-1"
              >
                <IconArrowRight className="h-4 w-4" />
                المدونة
              </Link>
              <span className="text-muted-foreground text-sm">/</span>
              <Badge variant="default">{post.category}</Badge>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-[42px] font-bold text-foreground leading-[1.3]">
              {post.title}
            </h1>

            {post.excerpt && (
              <p className="mt-5 text-muted-foreground text-lg md:text-xl leading-relaxed">
                {post.excerpt}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 mt-7 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-full bg-brand-100 flex items-center justify-center">
                  {post.author.image ? (
                    <Image
                      src={post.author.image}
                      alt={post.author.name}
                      width={36}
                      height={36}
                      className="rounded-full"
                    />
                  ) : (
                    <IconUser className="h-4 w-4 text-brand-500" />
                  )}
                </div>
                <span className="font-medium text-foreground">{post.author.name}</span>
              </div>
              <span className="h-4 w-px bg-border" />
              {publishDate && (
                <span className="flex items-center gap-1.5">
                  <IconCalendar className="h-4 w-4" />
                  {publishDate}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <IconClock className="h-4 w-4" />
                {post.readingTime} دقيقة قراءة
              </span>
              <span className="flex items-center gap-1.5">
                <IconEye className="h-4 w-4" />
                {post.viewsCount} مشاهدة
              </span>
            </div>

            <div className="mt-5 pt-5 border-t border-border">
              <ShareButtons title={post.title} slug={slug} />
            </div>
          </div>
        </section>

        {/* الصورة */}
        {post.thumbnail && (
          <div className="container mx-auto px-4 max-w-3xl mb-10">
            <div className="rounded-2xl overflow-hidden shadow-lg">
              <Image
                src={post.thumbnail}
                alt={post.title}
                width={900}
                height={600}
                className="w-full object-cover"
                priority
              />
            </div>
          </div>
        )}

        {/* المحتوى */}
        <article className="container mx-auto px-4 max-w-3xl pb-12">
          {headings.length > 2 && (
            <nav aria-label="محتويات المقال" className="mb-8 rounded-2xl border border-border bg-card p-5">
              <p className="font-bold text-foreground">في المقال ده</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {headings.map((h) => (
                  <li key={h.id}><a href={"#" + h.id} className="text-brand-700 hover:underline">{h.text}</a></li>
                ))}
              </ul>
            </nav>
          )}
          <div
            className="prose-custom"
            dangerouslySetInnerHTML={{ __html: renderContent(post.content) }}
          />

          {/* Tags + Like + Share */}
          <div className="mt-12 pt-6 border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-4">
              {post.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {post.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-3">
                <LikeButton slug={slug} />
                <ShareButtons title={post.title} slug={slug} />
              </div>
            </div>
          </div>
        </article>

        <CommentsSection slug={slug} />

        {/* CTA */}
        <div className="container mx-auto max-w-3xl px-4 pb-12">
          <FreeCourseCta title="عايز تطبّق الكلام ده عملي؟" />
        </div>

        {/* مقالات مشابهة */}
        {relatedPosts.length > 0 && (
          <section className="container mx-auto px-4 max-w-3xl pb-16">
            <h3 className="text-lg font-bold text-foreground mb-6">مقالات تانية هتعجبك</h3>
            <div className="grid gap-5 sm:grid-cols-3">
              {relatedPosts.map((related) => (
                <Link key={related.slug} href={`/blog/${related.slug}`} className="group">
                  <div className="rounded-xl border border-border overflow-hidden hover:shadow-md hover:border-brand-200 transition-all duration-300">
                    <div className="aspect-[3/2] bg-muted overflow-hidden">
                      {related.thumbnail ? (
                        <Image
                          src={related.thumbnail}
                          alt={related.title}
                          width={300}
                          height={169}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="h-full bg-gradient-to-br from-brand-100 to-brand-50 flex items-center justify-center">
                          <IconArticle className="h-8 w-8 text-brand-300" />
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <h4 className="text-sm font-semibold text-foreground line-clamp-2 group-hover:text-brand-600 transition-colors leading-relaxed">
                        {related.title}
                      </h4>
                      <span className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                        <IconClock className="h-3 w-3" /> {related.readingTime} دقيقة
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
