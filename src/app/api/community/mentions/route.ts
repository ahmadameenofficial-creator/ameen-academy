import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { suggestMentionMembers } from "@/lib/mentions";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "سجّل دخولك أولًا." }, { status: 401, headers });
  const params = new URL(req.url).searchParams;
  const scope = params.get("scope");
  const q = params.get("q")?.trim() ?? "";
  if ((scope !== "community" && scope !== "gallery") || q.length < 2 || q.length > 48)
    return NextResponse.json({ members: [] }, { headers });
  if (!rateLimit("mention-search:" + userId, { limit: 30, windowSeconds: 60 }).success)
    return NextResponse.json({ error: "استنى شوية قبل ما تبحث تاني." }, { status: 429, headers });

  try {
    const members = await suggestMentionMembers(scope, userId, q);
    return NextResponse.json({ members }, { headers });
  } catch {
    return NextResponse.json({ error: "معرفناش نحمّل الاقتراحات." }, { status: 503, headers });
  }
}
