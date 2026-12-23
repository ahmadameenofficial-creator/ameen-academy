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

> أكاديمية أمين هي منصة تعليمية عربية مصرية متخصصة في تعليم المهارات اللي تجيبلك فلوس في 2026 — تصميم جرافيك، ذكاء اصطناعي، فريلانس، ومهارات حديثة مطلوبة في سوق العمل.

## About
- **Founded:** 2026
- **Location:** Cairo, Egypt
- **Language:** Arabic (Egyptian dialect)
- **Founder:** Ahmed Ameen (أحمد أمين) — graphic designer with 10+ years of experience in the Egyptian and Gulf markets, and a former marketing manager
- **Website:** https://ameen.academy
- **Target Audience:** Arabic-speaking learners, primarily in Egypt and the Arab world

## What We Offer
- Professional online courses in graphic design, AI tools, freelancing, and modern marketable skills
- Video-based courses with lifetime access
- Completion certificates
- Student community for networking and support
- Courses taught in Egyptian Arabic for accessibility

## Course Topics
- Graphic Design (Photoshop, Illustrator, brand identity, social media design)
- AI Tools for Productivity (ChatGPT, Midjourney, Runway, Canva AI)
- Freelancing (how to start, find clients, build a portfolio, earn in USD)
- Modern Skills demanded in the 2026 job market

## Blog
- Ameen Academy publishes Arabic blog articles on: making money online, freelancing tips, AI tools, graphic design tutorials, and modern skills for the 2026 job market
- Blog URL: /blog
- Articles are written in Egyptian Arabic with practical, actionable advice

## Key Pages
- Homepage: /
- Free crash course: /free
- Workshop (flagship paid course): /workshop
- 1:1 mentorship (2000–6000 EGP, set after a consultation call): /mentorship
- All Courses: /courses
- Blog: /blog
- FAQ: /faq
- About: /about
- Contact: /contact
- Community: /community

## Pricing
- Courses are priced in Egyptian Pounds (EGP)
- Payment methods: Vodafone Cash and InstaPay
- 14-day money-back guarantee on all courses

## Unique Value Proposition
- Practical, project-based learning (not just theory)
- Taught in Egyptian Arabic (عامية مصرية) — not formal Arabic
- Courses designed to help learners earn money, not just gain knowledge
- Video content protected with signed URLs and watermarking
- Affordable pricing for the Egyptian market

## Social Media
- YouTube: https://www.youtube.com/channel/UCdL6IwwVgdND-0fGwHZay_Q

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
