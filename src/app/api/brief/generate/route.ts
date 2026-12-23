import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { generateBrief } from "@/lib/brief/engine";
import { FreshBriefError, freshConfigured, generateFreshBrief } from "@/lib/brief/fresh";
import { badRequest } from "@/lib/admin-api";

export const maxDuration = 30;
const schema = z.object({
  type: z.enum(["LOGO", "SOCIAL_POST", "BRAND_IDENTITY"]),
  level: z.enum(["BEGINNER", "INTERMEDIATE", "PRO"]),
  category: z.string().trim().min(1).max(80).optional(),
  market: z.enum(["EG", "SA", "KW", "AE"]).optional(),
  recent: z.array(z.string().trim().max(300)).max(9).optional(),
  recentBriefs: z.array(z.object({
    title: z.string().trim().min(2).max(160),
    goal: z.string().trim().min(2).max(300),
    scenario: z.string().trim().min(2).max(1800),
  })).max(3).optional(),
  useAI: z.boolean().optional(),
});
const markets = { EG: "مصر", SA: "السعودية", KW: "الكويت", AE: "الإمارات" };
class QuotaExceeded extends Error {}

async function reserve(userId: string) {
  const day = new Date().toISOString().slice(0, 10);
  // Both limits are shared across all serverless instances. The transaction
  // rolls the first reservation back if the other limit is already reached.
  await prisma.$transaction(async tx => {
    for (const [key, limit] of [["global", 100], ["user:" + userId, 6]] as const) {
      const changed = await tx.$queryRaw<{count: number}[]>`
        INSERT INTO "BriefGenerationQuota" ("key", "day", "count") VALUES (${key}, ${day}, 1)
        ON CONFLICT ("key") DO UPDATE
        SET "day" = EXCLUDED."day",
            "count" = CASE WHEN "BriefGenerationQuota"."day" = EXCLUDED."day"
                      THEN "BriefGenerationQuota"."count" + 1 ELSE 1 END
        WHERE "BriefGenerationQuota"."day" < EXCLUDED."day"
           OR ("BriefGenerationQuota"."day" = EXCLUDED."day" AND "BriefGenerationQuota"."count" < ${limit})
        RETURNING "count"
      `;
      if (changed.length !== 1) throw new QuotaExceeded();
    }
  });
}

/** المحاولة اللي فشلت متتحسبش على الطالب. الحد العام بيفضل محسوب لأنه بيحمي تكلفة الـ AI */
async function refund(userId: string) {
  const day = new Date().toISOString().slice(0, 10);
  await prisma.$executeRaw`
    UPDATE "BriefGenerationQuota" SET "count" = "count" - 1
    WHERE "key" = ${"user:" + userId} AND "day" = ${day} AND "count" > 0
  `.catch(() => {});
}

export async function POST(req: Request) {
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return badRequest("راجع النوع والمستوى وبيانات البريف.");
  const { type, level, category, market, recent, recentBriefs, useAI } = input.data;
  if (!useAI) return NextResponse.json({ brief: await generateBrief({ type, level, category }) });
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "سجّل دخولك عشان تولّد بريف بالـAI." }, { status: 401 });
  if (!freshConfigured()) {
    return NextResponse.json({ error: "توليد الـAI مش متاح حاليًا. تقدر تختار تمرين سريع." }, { status: 503 });
  }
  let phase: "quota" | "provider" = "quota";
  try {
    await reserve(userId);
    phase = "provider";
    const brief = await generateFreshBrief({ type, level, category, market: market && markets[market], recent, recentBriefs });
    return NextResponse.json({ brief }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (phase === "provider") await refund(userId);
    if (error instanceof QuotaExceeded)
      return NextResponse.json({ error: "وصلنا لحد التوليد النهارده. جرّب بكرة أو اختار تمرين سريع." }, { status: 429 });
    if (error instanceof FreshBriefError) {
      console.error("[brief-generation]", { phase, kind: error.kind, ...(error.status ? { status: error.status } : {}) });
      if (error.kind === "duplicate") {
        return NextResponse.json(
          { error: "الـAI رجّع فكرة شبه بريف سابق. جرّب تاني عشان نطلع بفكرة مختلفة." },
          { status: 409, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (error.kind === "provider_busy") {
        return NextResponse.json(
          { error: "خدمة الـAI مشغولة دلوقتي. جرّب بعد شوية أو اختار تمرين سريع." },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
    } else {
      const code = typeof error === "object" && error !== null && "code" in error &&
        typeof error.code === "string" && /^P[0-9]{4}$/.test(error.code) ? error.code : undefined;
      console.error("[brief-generation]", { phase, kind: "unexpected", ...(code ? { code } : {}) });
    }
    return NextResponse.json({ error: "مقدرناش نطلّع بريف جديد دلوقتي. جرّب تاني أو اختار تمرين سريع." }, { status: 502 });
  }
}
