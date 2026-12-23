import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidCommentEmailToken, setCommentEmails } from "@/lib/comment-email-prefs";

/** بيستقبل زرار الصفحة، وكمان زرار "إلغاء الاشتراك" اللي Gmail بيظهره فوق الرسالة */
export async function POST(req: Request) {
  const params = new URL(req.url).searchParams;
  const userId = params.get("u") ?? "";
  const token = params.get("t") ?? "";
  if (!userId || !isValidCommentEmailToken(userId, token)) return NextResponse.json({ error: "اللينك مش صحيح" }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (user) await setCommentEmails(userId, params.get("on") === "1");
  const back = new URLSearchParams({ u: userId, t: token });
  return new NextResponse(null, { status: 303, headers: { Location: `/email/comments?${back}` } });
}
