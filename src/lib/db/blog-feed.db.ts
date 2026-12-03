import { unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BLOG_FEED_CACHE_TAG, BLOG_TOPICS } from "@/lib/blog-topics";

export const BLOG_PAGE_SIZE = 12;

export const getBlogFeedPage = unstable_cache(
  async (topicKey: string, cursor: string | null) => {
    const topic = BLOG_TOPICS.find(({ key }) => key === topicKey);
    const where: Prisma.BlogPostWhereInput = { isPublished: true };
    if (topic) {
      where.OR = [{ category: { in: [...topic.categories] } }];
      if (topic.tags.length) where.OR.push({ tags: { hasSome: [...topic.tags] } });
    }
    if (cursor) {
      // Never anchor the public feed to an unpublished or unrelated record.
      const anchor = await prisma.blogPost.findFirst({ where: { ...where, id: cursor }, select: { id: true } });
      if (!anchor) return { posts: [], next: null, invalidCursor: true };
    }
    const rows = await prisma.blogPost.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { publishedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: BLOG_PAGE_SIZE + 1,
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        category: true,
        thumbnail: true,
        isFeatured: true,
        readingTime: true,
        publishedAt: true,
        author: { select: { name: true } },
      },
    });
    // Do not depend on Date objects surviving a cold/warm Next data-cache read.
    const posts = rows.slice(0, BLOG_PAGE_SIZE).map(({ publishedAt, ...post }) => ({
      ...post,
      publishedAt: publishedAt?.toISOString() ?? null,
    }));
    return {
      posts,
      next: rows.length > BLOG_PAGE_SIZE ? posts.at(-1)?.id ?? null : null,
      invalidCursor: false,
    };
  },
  ["public-blog-feed-v1"],
  { revalidate: 60, tags: [BLOG_FEED_CACHE_TAG] },
);
