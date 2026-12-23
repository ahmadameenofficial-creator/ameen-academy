import { NextResponse } from "next/server";
import { sendOnboardingEmails } from "@/lib/onboarding-emails";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel بينادي ده مرة في اليوم. النداء الزيادة مبيبعتش حاجة تاني، لأن كل إيميل بيتحجز لصاحبه مرة واحدة */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await sendOnboardingEmails());
  } catch (error) {
    console.error("[onboarding]", error instanceof Error ? error.message : "failed");
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
