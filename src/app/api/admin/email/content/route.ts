import { NextResponse } from "next/server";
import { requireAdminApi, unauthorized } from "@/lib/admin-api";
import type { EmailItem } from "@/lib/campaign-email";
import { prisma } from "@/lib/prisma";

const SITE = "https://ameen.academy";

function image(src: string | null) {
  if (!src) return "";
  if (src.startsWith("/")) return SITE + src;
  return src.startsWith("https://") ? src : "";
}
const short = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, 160);

/** محتوى الموقع المنشور اللي ينفع يتحط كارت في الإيميل */
export async function GET() {
  if (!(await requireAdminApi("email"))) return unauthorized();
  const [posts, courses, briefs] = await Promise.all([
    prisma.blogPost.findMany({ where: { isPublished: true }, orderBy: { publishedAt: "desc" }, take: 100, select: { slug: true, title: true, excerpt: true, thumbnail: true } }),
    prisma.course.findMany({ where: { isPublished: true, price: 0 }, orderBy: { createdAt: "desc" }, select: { slug: true, title: true, shortDescription: true, thumbnail: true } }),
    prisma.brief.findMany({ where: { isPublished: true }, orderBy: { createdAt: "desc" }, take: 60, select: { slug: true, title: true, clientBusiness: true } }),
  ]);
  const groups: { label: string; items: EmailItem[] }[] = [
    { label: "مقالات", items: posts.map((p) => ({ title: p.title, text: short(p.excerpt), url: `${SITE}/blog/${encodeURIComponent(p.slug)}`, image: image(p.thumbnail) })) },
    { label: "كورسات", items: courses.map((c) => ({ title: c.title, text: short(c.shortDescription), url: `${SITE}/courses/${encodeURIComponent(c.slug)}`, image: image(c.thumbnail) })) },
    { label: "بريفات", items: briefs.map((b) => ({ title: b.title, text: short(b.clientBusiness), url: `${SITE}/brief/${encodeURIComponent(b.slug)}`, image: "" })) },
    {
      label: "صفحات",
      items: [
        { title: "مكتبة الأكاديمية", text: "كتب ومراجع للمصممين", url: `${SITE}/library`, image: "" },
        { title: "معرض أعمال الطلبة", text: "شوف حلول المصممين للبريفات", url: `${SITE}/brief/gallery`, image: "" },
      ],
    },
  ];
  return NextResponse.json({ groups: groups.filter((g) => g.items.length) });
}
