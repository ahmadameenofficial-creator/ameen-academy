import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { INDEXABLE_BRIEF } from "@/lib/brief/indexing";

export const revalidate = 3600;

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://ameen.academy";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/courses`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/free`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/mentorship`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/blog`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/library`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/about`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/contact`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/faq`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/terms`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  const briefHubPages: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/brief`,
      changeFrequency: "daily",
      priority: 0.8,
    },
    ...["logo", "social-media", "brand-identity"].map((topic) => ({
      url: `${BASE_URL}/brief/${topic}`,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    {
      url: `${BASE_URL}/brief/explore`,
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/brief/gallery`,
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/brief/leaderboard`,
      changeFrequency: "daily",
      priority: 0.6,
    },
  ];

  const [courses, blogPosts, briefs] = await Promise.all([
    prisma.course.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    }),
    prisma.blogPost.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    }),
    prisma.brief.findMany({
      where: INDEXABLE_BRIEF,
      select: { slug: true, updatedAt: true },
      orderBy: { createdAt: "desc" },
      take: 5000,
    }),
  ]);

  const submissions = await prisma.briefSubmission.findMany({
    where: { status: "PUBLISHED", brief: { isPublished: true } },
    select: { id: true, updatedAt: true },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  const coursePages: MetadataRoute.Sitemap = courses.map((course) => ({
    url: `${BASE_URL}/courses/${course.slug}`,
    lastModified: course.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const blogPages: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${BASE_URL}/blog/${encodeURIComponent(post.slug)}`,
    lastModified: post.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const briefPages: MetadataRoute.Sitemap = briefs.map((brief) => ({
    url: `${BASE_URL}/brief/${encodeURIComponent(brief.slug)}`,
    lastModified: brief.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  const submissionPages: MetadataRoute.Sitemap = submissions.map((s) => ({
    url: `${BASE_URL}/brief/submissions/${s.id}`,
    lastModified: s.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.5,
  }));

  return [
    ...staticPages,
    ...briefHubPages,
    ...coursePages,
    ...blogPages,
    ...briefPages,
    ...submissionPages,
  ];
}
