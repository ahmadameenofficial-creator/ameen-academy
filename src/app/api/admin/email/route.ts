import { NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { auditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { renderCampaignHtml } from "@/lib/campaign-email";
import { campaignName, contentSchema, recipientsSchema, type CampaignInput } from "@/lib/campaign-input";
import { protectPdf } from "@/lib/pdf-protect";
import { emailsOff, emailToken } from "@/lib/comment-email-prefs";
import { unfinished } from "@/lib/email-templates";

export const maxDuration = 60;

const SEGMENT_NAME = "ameen-academy-users";
const FROM = process.env.EMAIL_FROM || "Ameen Academy <noreply@ameen.academy>";
const PAUSE_MS = 600; // حد Resend على عدد الطلبات في الثانية
const SYNC_BUDGET_MS = 40_000;

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://ameen.academy";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("test"), audience: z.enum(["all", "emails"]), content: contentSchema }),
  z.object({ action: z.literal("send"), expected: z.number().int().positive(), content: contentSchema }),
  z.object({ action: z.literal("direct"), requestId: z.string().uuid(), to: recipientsSchema, content: contentSchema }),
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

/** بيرجّع مرفقات كل مستلم. ملفات الـ PDF المحمية بيتكتب على كل صفحة فيها إيميله */
async function attachmentsFor(c: CampaignInput) {
  const files = await Promise.all(
    c.files.map(async (f) => {
      if (!c.protect || !/\.pdf$/i.test(f.name)) return { ...f, bytes: null };
      const res = await fetch(f.url);
      if (!res.ok) throw new Error(`file ${res.status}`);
      return { ...f, bytes: new Uint8Array(await res.arrayBuffer()) };
    }),
  );
  return async (email: string) =>
    files.length
      ? Promise.all(files.map(async (f) => (f.bytes ? { filename: f.name, content: (await protectPdf(f.bytes, email)).toString("base64") } : { filename: f.name, path: f.url })))
      : undefined;
}

/** رسالة منفصلة لكل شخص، فمحدش بيشوف إيميل التاني. اللي لاغي الاشتراك بيتساب */
async function sendDirect(resend: Resend, to: string[], c: CampaignInput, requestId: string) {
  const users = await prisma.user.findMany({
    where: { email: { in: to, mode: "insensitive" } },
    select: { id: true, email: true },
  });
  const userIds = new Map(users.map((u) => [u.email.toLowerCase(), u.id]));
  const attachments = await attachmentsFor(c);
  const sent: string[] = [];
  const skipped: string[] = [];
  const failed: string[] = [];
  for (const email of to) {
    const userId = userIds.get(email);
    await pause();
    const contact = await resend.contacts.get({ email });
    if (contact.error && contact.error.name !== "not_found") {
      // مش عارفين لغى الاشتراك ولا لأ، فمنبعتش
      console.error("[admin-email] contact", contact.error.name);
      failed.push(email);
      continue;
    }
    if (contact.data?.unsubscribed || (userId && (await emailsOff("tips", userId)))) {
      skipped.push(email);
      continue;
    }
    const query = userId ? new URLSearchParams({ u: userId, t: emailToken("tips", userId) }).toString() : null;
    await pause();
    const { error } = await resend.emails.send(
      {
        from: FROM,
        to: email,
        subject: c.subject,
        html: renderCampaignHtml(c, query && `${APP_URL}/email/tips?${query.replace("&", "&amp;")}`),
        attachments: await attachments(email),
        ...(query && {
          headers: {
            "List-Unsubscribe": `<${APP_URL}/api/email/tips?${query}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }),
      },
      // لو نفس المحاولة اتكررت، اللي وصله مبيوصلوش تاني
      { idempotencyKey: `direct/${requestId}/${email}` },
    );
    if (error) {
      console.error("[admin-email] direct", error.name);
      failed.push(email);
    } else sent.push(email);
  }
  return { sent, skipped, failed };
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
  if (!parsed.success) return badRequest("راجع الإيميلات والعنوان والنص. والزرار يا إما كلام ورابط بـ https، يا إما فاضي خالص.");
  const input = parsed.data;
  if (input.action === "send" || input.action === "direct") {
    const gap = unfinished(input.content);
    if (gap) return badRequest(`لسه فيه حاجة ناقصة: ${gap}`);
    if (input.action === "send" && input.content.protect) return badRequest("الكتاب المحمي بيتبعت لإيميلات محددة بس، عشان كل نسخة عليها إيميل صاحبها.");
  }
  const resend = new Resend(process.env.RESEND_API_KEY);

  try {
    if (input.action === "test") {
      const to = session.user.email;
      if (!to) return badRequest("حسابك مفيهوش إيميل");
      const all = input.audience === "all";
      must(await resend.emails.send({
        from: FROM,
        to,
        subject: `[تجربة] ${input.content.subject}`,
        html: renderCampaignHtml(input.content, all ? "https://ameen.academy" : null, all),
        attachments: all ? undefined : await (await attachmentsFor(input.content))(to),
      }));
      return NextResponse.json({ ok: true });
    }

    if (input.action === "direct") {
      const result = await sendDirect(resend, input.to, input.content, input.requestId);
      if (result.sent.length) {
        auditLog({ userId: session.user.id, action: "email.direct", details: `${input.content.subject} (${result.sent.join("، ")})` });
      }
      return NextResponse.json(result);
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
    const { subject, preview } = input.content;
    const name = campaignName(input.content);
    await pause();
    const previous = must(await resend.broadcasts.list({ limit: 100 })).data.filter((b) => b.name === name);
    if (previous.some((b) => b.status !== "draft")) {
      return NextResponse.json({ error: "الإيميل ده اتبعت قبل كده بنفس النص." }, { status: 409 });
    }
    const message = { from: FROM, subject, previewText: preview || undefined, html: renderCampaignHtml(input.content, "{{{RESEND_UNSUBSCRIBE_URL}}}", true) };
    let id = previous[0]?.id;
    await pause();
    // مسودة من محاولة فشلت: بنحدّثها عشان تتبعت بالشكل اللي ظاهر دلوقتي
    if (id) must(await resend.broadcasts.update(id, message));
    else id = must(await resend.broadcasts.create({ name, segmentId: a.segmentId, ...message })).id;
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
