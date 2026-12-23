import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { auditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { renderCampaignHtml } from "@/lib/campaign-email";

export const maxDuration = 60;

const SEGMENT_NAME = "ameen-academy-users";
const FROM = process.env.EMAIL_FROM || "Ameen Academy <noreply@ameen.academy>";
const PAUSE_MS = 600; // حد Resend على عدد الطلبات في الثانية
const SYNC_BUDGET_MS = 40_000;

const content = {
  subject: z.string().trim().min(3).max(150),
  preview: z.string().trim().max(200),
  body: z.string().trim().min(20).max(8000),
  buttonText: z.string().trim().min(2).max(60),
  buttonUrl: z.string().url().startsWith("https://"),
};
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("test"), ...content }),
  z.object({ action: z.literal("send"), expected: z.number().int().positive(), ...content }),
]);

const pause = () => new Promise((r) => setTimeout(r, PAUSE_MS));

/** بيرمي رسالة Resend لو الطلب فشل، بدل ما نكمّل على نتيجة ناقصة */
function must<T>(res: { data: T | null; error: { name: string; message: string } | null }): T {
  if (res.error || !res.data) throw new Error(res.error ? `${res.error.name}: ${res.error.message}` : "empty response");
  return res.data;
}

async function eligibleUsers() {
  const users = await prisma.user.findMany({
    where: { isBanned: false },
    select: { email: true },
  });
  const emails = users.map((u) => u.email.trim().toLowerCase());
  return new Set(emails.filter((e) => z.string().email().safeParse(e).success));
}

async function findSegment(resend: Resend) {
  const { data } = must(await resend.segments.list({ limit: 100 }));
  return data.find((s) => s.name === SEGMENT_NAME)?.id ?? null;
}

async function segmentContacts(resend: Resend, segmentId: string) {
  const all = new Map<string, boolean>(); // الإيميل → لاغي الاشتراك؟
  let after: string | undefined;
  for (;;) {
    await pause();
    const page = must(await resend.contacts.list({ segmentId, limit: 100, ...(after ? { after } : {}) }));
    for (const c of page.data) all.set(c.email.toLowerCase(), c.unsubscribed);
    if (!page.has_more || !page.data.length) return all;
    after = page.data[page.data.length - 1].id;
  }
}

async function audience(resend: Resend) {
  const eligible = await eligibleUsers();
  const segmentId = await findSegment(resend);
  const contacts = segmentId ? await segmentContacts(resend, segmentId) : new Map<string, boolean>();
  const missing = [...eligible].filter((e) => !contacts.has(e));
  const stale = [...contacts.keys()].filter((e) => !eligible.has(e));
  const unsubscribed = [...contacts].filter(([e, u]) => u && eligible.has(e)).length;
  return { segmentId, eligible, missing, stale, unsubscribed, recipients: eligible.size - unsubscribed };
}

export async function GET() {
  if (!(await requireAdminApi("email"))) return unauthorized();
  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ error: "RESEND_API_KEY مش متضاف على Vercel" }, { status: 503 });
  }
  try {
    const a = await audience(new Resend(process.env.RESEND_API_KEY));
    return NextResponse.json({
      registered: a.eligible.size,
      recipients: a.recipients,
      unsubscribed: a.unsubscribed,
      pending: a.missing.length + a.stale.length,
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: Request) {
  const session = await requireAdminApi("email");
  if (!session) return unauthorized();
  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ error: "RESEND_API_KEY مش متضاف على Vercel" }, { status: 503 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("راجع العنوان والنص ورابط الزرار (لازم يبدأ بـ https)");
  const input = parsed.data;
  const resend = new Resend(process.env.RESEND_API_KEY);

  try {
    if (input.action === "test") {
      const to = session.user.email;
      if (!to) return badRequest("حسابك مفيهوش إيميل");
      must(await resend.emails.send({
        from: FROM,
        to,
        subject: `[تجربة] ${input.subject}`,
        html: renderCampaignHtml(input, "https://ameen.academy"),
      }));
      return NextResponse.json({ ok: true });
    }

    const a = await audience(resend);

    if (input.action === "sync") {
      const started = Date.now();
      let segmentId = a.segmentId;
      if (!segmentId) {
        await pause();
        segmentId = must(await resend.segments.create({ name: SEGMENT_NAME })).id;
      }
      let done = 0;
      const inTime = () => Date.now() - started < SYNC_BUDGET_MS;
      for (const email of a.missing) {
        if (!inTime()) break;
        await pause();
        // لو الكونتاكت موجود بنضيفه للمجموعة بس، من غير ما نلمس حالة اشتراكه
        const existing = await resend.contacts.get({ email });
        await pause();
        if (existing.data) must(await resend.contacts.segments.add({ email, segmentId }));
        else if (existing.error?.name === "not_found") must(await resend.contacts.create({ email, segments: [{ id: segmentId }] }));
        else must(existing);
        done++;
      }
      for (const email of a.stale) {
        if (!inTime()) break;
        await pause();
        must(await resend.contacts.segments.remove({ email, segmentId }));
        done++;
      }
      return NextResponse.json({ pending: a.missing.length + a.stale.length - done });
    }

    if (!a.segmentId || a.missing.length || a.stale.length) {
      return NextResponse.json({ error: "قايمة المستلمين اتغيرت. جهّزها تاني." }, { status: 409 });
    }
    if (a.recipients !== input.expected) {
      return NextResponse.json({ error: `عدد المستلمين بقى ${a.recipients}. راجعه وأكّد تاني.` }, { status: 409 });
    }

    // نفس الرسالة متتبعتش مرتين، حتى لو الزرار اتداس تاني
    const { subject, preview, body, buttonText, buttonUrl } = input;
    const name = "site-" + createHash("sha256").update(JSON.stringify([subject, preview, body, buttonText, buttonUrl])).digest("hex").slice(0, 16);
    await pause();
    const previous = must(await resend.broadcasts.list({ limit: 100 })).data.filter((b) => b.name === name);
    if (previous.some((b) => b.status !== "draft")) {
      return NextResponse.json({ error: "الإيميل ده اتبعت قبل كده بنفس النص." }, { status: 409 });
    }
    let id = previous[0]?.id;
    if (!id) {
      await pause();
      id = must(await resend.broadcasts.create({
        name,
        segmentId: a.segmentId,
        from: FROM,
        subject,
        previewText: preview || undefined,
        html: renderCampaignHtml(input, "{{{RESEND_UNSUBSCRIBE_URL}}}"),
      })).id;
    }
    await pause();
    must(await resend.broadcasts.send(id));
    auditLog({ userId: session.user.id, action: "email.send", target: id, details: `${subject} (${a.recipients} شخص)` });
    return NextResponse.json({ ok: true, recipients: a.recipients });
  } catch (error) {
    return fail(error);
  }
}

function fail(error: unknown) {
  const detail = error instanceof Error ? error.message : "unknown";
  console.error("[admin-email]", detail);
  const restricted = detail.includes("restricted_api_key");
  return NextResponse.json(
    { error: restricted ? "مفتاح Resend الحالي بيبعت بس. محتاج مفتاح Full access." : `Resend رفض الطلب: ${detail}` },
    { status: 502 },
  );
}
