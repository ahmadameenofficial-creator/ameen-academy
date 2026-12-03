import assert from "node:assert/strict";
import test from "node:test";
import { FreshBriefError, generateFreshBrief } from "../src/lib/brief/fresh";

const fixture = {
  clientName: "ركنة",
  clientBusiness: "مكتبة محلية توفر مساحة قراءة",
  businessCategory: "ثقافة",
  title: "علامة لمكتبة بتفتح بالليل",
  scenario: "إحنا مكتبة صغيرة في الحي وعايزين الناس تعرف إننا فتحنا مساحة قراءة ليلية. مهم تفضل العلامة مقروءة من الشارع وفي الطباعة.",
  audience: "طلاب الجامعة الراجعين متأخر وعايزين مكان هادي",
  brandTone: "ودود وبسيط",
  constraints: { deadline: "أسبوع", notes: "اللافتة أحادية اللون" },
  deliverables: [{ name: "الشعار", format: "SVG", size: "نسخة عمودية" }],
  details: {
    goal: "التعريف بساعات القراءة الليلية",
    keyMessage: "مكان هادي بعد يوم طويل",
    brandStory: "مكتبة الحي وسّعت مساحة القراءة",
    customerInsight: "الناس بتشوف اللافتة من آخر الشارع",
    designRationale: "اختبر قراءة الشكل بلون واحد",
    mustInclude: ["الاسم", "رمز بسيط"],
    moodKeywords: ["هادي", "محلي"],
    dos: ["اختبر التصغير", "جرّب أبيض وأسود"],
    donts: ["بلاش تفاصيل كتير", "بلاش مؤثرات لامعة"],
  },
};
const opts = { type: "LOGO", level: "BEGINNER" } as const;
const ok = () => Response.json({ candidates: [{ finishReason: "STOP", content: {
  parts: [{ thought: true, text: "not the answer" }, { text: JSON.stringify(fixture) }],
} }] });
const isFailure = (kind: FreshBriefError["kind"], status?: number) =>
  (error: unknown) => error instanceof FreshBriefError && error.kind === kind && error.status === status;

test("Gemini request and safe failure classification", async (t) => {
  const original = globalThis.fetch;
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.BRIEF_GEMINI_MODEL;
  t.after(() => {
    globalThis.fetch = original;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.BRIEF_GEMINI_MODEL;
    else process.env.BRIEF_GEMINI_MODEL = oldModel;
  });
  process.env.GEMINI_API_KEY = "mock-key";
  let reply = ok;
  let requested: { url: string; init?: RequestInit } | undefined;
  globalThis.fetch = async (req, init) => {
    requested = { url: String(req), init };
    return reply();
  };

  for (const legacy of [undefined, "  ", "gemini-2.5-flash"]) {
    if (legacy === undefined) delete process.env.BRIEF_GEMINI_MODEL;
    else process.env.BRIEF_GEMINI_MODEL = legacy;
    const brief = await generateFreshBrief(opts);
    assert.equal(brief.title, fixture.title);
    assert.equal(brief.source, "AI");
    assert.match(requested!.url, /gemini-3\.5-flash-lite:generateContent$/);
    assert.equal(new URL(requested!.url).search, "");
    const params = JSON.parse(requested!.init!.body as string).generationConfig;
    assert.deepEqual(params.thinkingConfig, { thinkingLevel: "MINIMAL" });
    assert.equal(params.responseMimeType, "application/json");
    assert.equal(params.responseJsonSchema.type, "object");
  }
  process.env.BRIEF_GEMINI_MODEL = "gemini-3.8-flash";
  await generateFreshBrief(opts);
  assert.match(requested!.url, /gemini-3\.8-flash:generateContent$/);
  assert.equal(JSON.parse(requested!.init!.body as string).generationConfig.thinkingConfig, undefined);

  const attempts: RequestInit[] = [];
  globalThis.fetch = async (_req, init) => {
    attempts.push(init!);
    return reply();
  };
  reply = () => attempts.length === 1 ? new Response("busy", { status: 503 }) : ok();
  assert.equal((await generateFreshBrief(opts)).title, fixture.title);
  assert.equal(attempts.length, 2);
  assert.ok(attempts[0].signal);
  assert.equal(attempts[0].signal, attempts[1].signal, "one timeout covers both attempts");
  assert.equal(attempts[0].body, attempts[1].body, "the same model request is retried");

  attempts.length = 0;
  reply = () => new Response("provider overload details", { status: 503 });
  await assert.rejects(generateFreshBrief(opts), isFailure("provider_busy", 503));
  assert.equal(attempts.length, 2);

  for (const status of [401, 403, 429, 500, 502]) {
    attempts.length = 0;
    reply = () => new Response("provider details", { status });
    await assert.rejects(generateFreshBrief(opts), isFailure("provider_http", status));
    assert.equal(attempts.length, 1, "retry only explicit 503");
  }

  reply = () => new Response("sensitive provider body", { status: 400 });
  await assert.rejects(generateFreshBrief(opts), isFailure("provider_http", 400));
  reply = () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS" }] });
  await assert.rejects(generateFreshBrief(opts), isFailure("provider_truncated"));
  reply = () => Response.json({ promptFeedback: { blockReason: "SAFETY" } });
  await assert.rejects(generateFreshBrief(opts), isFailure("provider_blocked"));
  reply = () => new Response("not a JSON envelope");
  await assert.rejects(generateFreshBrief(opts), isFailure("provider_payload"));
  reply = () => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "no" }] } }] });
  await assert.rejects(generateFreshBrief(opts), isFailure("invalid_json"));
  attempts.length = 0;
  reply = () => { throw new DOMException("network aborted", "TimeoutError"); };
  await assert.rejects(generateFreshBrief(opts), isFailure("provider_timeout"));
  assert.equal(attempts.length, 1, "timeout is not retried");
  reply = ok;
  await assert.rejects(generateFreshBrief({ ...opts, recentBriefs: [{ title: fixture.title, goal: fixture.details.goal, scenario: fixture.scenario }] }), isFailure("duplicate"));
});
