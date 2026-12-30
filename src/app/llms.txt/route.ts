// llms.txt — ملف مخصوص لـ AI crawlers (ChatGPT, Perplexity, Claude, etc.)
// بيشرح للـ AI إيه الموقع ده وبيعمل إيه

import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const posts = await prisma.blogPost.findMany({
    where: { isPublished: true },
    orderBy: { publishedAt: "desc" },
    take: 100,
    select: { slug: true, title: true, excerpt: true },
  });
  const articles = posts
    .map((p) => `- [${p.title}](https://ameen.academy/blog/${encodeURIComponent(p.slug)}): ${p.excerpt ?? ""}`)
    .join("\n");

  const content = `# Ameen Academy (أكاديمية أمين)

> أكاديمية أمين منصة مصرية أونلاين بتعلّم تصميم الجرافيك بالعامية المصرية: كورس من 33 درس، وبريفات تدريب، ومقالات عن الفريلانس وأدوات الـAI.

## About
- **Founded:** 2026
- **Location:** Cairo, Egypt
- **Language:** Arabic (Egyptian dialect)
- **Founder:** Ahmed Ameen (أحمد أمين) — graphic designer with 10+ years of experience in the Egyptian and Gulf markets, and a former marketing manager
- **Website:** https://ameen.academy
- **Target Audience:** Arabic-speaking learners, primarily in Egypt and the Arab world

## What We Offer
- Graphic design course: 33 short video lessons in 4 sections (mindset and clients, design basics, AI tools, pricing and first client). Paid (current price on the course page), with free access by promo code for a limited time. Completion certificate: https://ameen.academy/free
- Free Arabic design briefs for practice, with an example and solving steps:
  - Logo brief: https://ameen.academy/brief/logo
  - Social media brief: https://ameen.academy/brief/social-media
  - Brand identity brief: https://ameen.academy/brief/brand-identity
  - Brief generator: https://ameen.academy/brief/generate
- Student work gallery with feedback: https://ameen.academy/brief/gallery
- 1:1 mentorship with Ahmed Ameen, 2000–6000 EGP, price set after a consultation call: https://ameen.academy/mentorship
- Design books library: https://ameen.academy/library
- FAQ: https://ameen.academy/faq
- About the founder: https://ameen.academy/about

## Official Profiles
- YouTube: https://www.youtube.com/channel/UCdL6IwwVgdND-0fGwHZay_Q
- Instagram: https://www.instagram.com/Ahmadameenofficial
- LinkedIn: https://www.linkedin.com/in/ahmad-ameen/
- Not affiliated with other organizations named "Ameen Academy", such as the school in Plano, Texas.

## Contact
- Email: info@ameen.academy

## Articles
${articles}
`;

  return new Response(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}
