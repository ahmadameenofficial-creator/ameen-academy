import { prisma } from "@/lib/prisma";
import { SITE_CONFIG } from "@/lib/constants";

export const revalidate = 3600;
export const dynamic = "force-dynamic";

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET() {
  const posts = await prisma.blogPost.findMany({
    where: { isPublished: true },
    orderBy: { publishedAt: "desc" },
    take: 50,
    select: { slug: true, title: true, excerpt: true, publishedAt: true },
  });
  const items = posts.map((p) => {
    const url = SITE_CONFIG.url + "/blog/" + encodeURIComponent(p.slug);
    return `<item><title>${xml(p.title)}</title><link>${url}</link><guid>${url}</guid><description>${xml(p.excerpt || p.title)}</description>${p.publishedAt ? `<pubDate>${p.publishedAt.toUTCString()}</pubDate>` : ""}</item>`;
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>مدونة أكاديمية أمين</title><link>${SITE_CONFIG.url}/blog</link><description>تصميم جرافيك وشغل حر وذكاء اصطناعي بالعربي</description><language>ar</language>${items.join("")}</channel></rss>`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
