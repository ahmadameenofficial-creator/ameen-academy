import assert from "node:assert/strict";
import test from "node:test";
import { FreshBriefError, generateFreshBrief, parseFreshBrief } from "./fresh";

const input = { type: "SOCIAL_POST", level: "PRO", category: "أغذية", market: "مصر" } as const;
const object = {
  clientName: "بسمة كامل", clientBusiness: "سلة الضهر", businessCategory: "وجبات جاهزة",
  title: "اشتراك غدا للفرق الصغيرة",
  scenario: "أنا بسمة وبجهز وجبات غدا لمكاتب حجمها صغير. الناس بتبعت طلباتها في كذا رسالة ومواعيد التسليم بتتلخبط. عايزة حملة تخلي مدير المكتب يحجز للكل من رابط واحد.",
  audience: "مديرو مكاتب صغيرة في الدقي", brandTone: "مختصر وعفوي",
  constraints: { deadline: "خمسة أيام عمل", notes: "لا نذكر سعر غير متفق عليه." },
  deliverables: [{ name: "بوستات الحملة", format: "PNG مع المصدر", size: "1080 × 1350" }],
  details: {
    goal: "زيادة طلبات تجارب وجبة الفريق من نموذج الحجز", keyMessage: "احجز غدا الفريق من رابط واحد",
    brandStory: "مطبخ قريب من المكاتب", customerInsight: "المدير مشغول ومش عايز يجمع طلبات الموظفين واحد واحد",
    designRationale: "وضّح خطوة الطلب قبل إبراز الوجبات",
    mustInclude: ["طريقة الحجز", "منطقة التوصيل"], moodKeywords: ["هادئ", "عملي"],
    dos: ["اختبر القراءة على الموبايل", "خلّي الطلب واضح"], donts: ["لا تخترع أسعار", "لا تضف وعود توصيل"],
    campaign: { theme: "غدا من غير رسايل كتير", hashtag: "#سلة_الضهر", posts: [
      { role: "مشكلة", headline: "بتجمع الطلبات إزاي؟", subline: "الرسايل بتتوه", cta: "احفظ المثال" },
      { role: "حل", headline: "رابط واحد للفريق", subline: "من غير قوائم ورق", cta: "شوف الخطوات" },
      { role: "طريقة", headline: "اختار الوجبات", subline: "وهنوصلها للمكتب", cta: "شوف المنيو" },
      { role: "تجربة", headline: "جرّب غدا يوم واحد", subline: "من غير التزام شهري", cta: "احجز تجربة" },
    ] },
  },
};

test("keeps generated data, applies requested metadata, and rejects repeated ideas or campaign angles", () => {
  const raw = JSON.stringify(object);
  const b = parseFreshBrief(raw, input);
  assert.equal(b.source, "AI");
  assert.equal(b.businessCategory, input.category);
  assert.equal(b.details.campaign?.posts.length, 4);
  assert.equal(parseFreshBrief(raw, { ...input, recent: [object.clientBusiness] }).title, object.title);
  assert.throws(() => parseFreshBrief(raw, { ...input, recent: [object.title, object.clientBusiness, object.details.goal] }), /duplicate/);
  const dup = structuredClone(object);
  dup.details.campaign.posts[1] = dup.details.campaign.posts[0];
  assert.throws(() => parseFreshBrief(JSON.stringify(dup), input), /campaign/);
  assert.equal(parseFreshBrief(raw, { ...input, type: "LOGO" }).details.campaign, undefined);
});

test("uses structured provider output with no template fallback, including on provider failure", async () => {
  const original = globalThis.fetch;
  const oldKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "mock-credential";
  try {
    globalThis.fetch = async (url, init) => {
      assert.match(String(url), /^https:\/\/generativelanguage\.googleapis\.com\//);
      assert.doesNotMatch(String(url), /mock-credential/);
      assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "mock-credential");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.generationConfig.responseMimeType, "application/json");
      assert.equal(JSON.parse(body.contents[0].parts[0].text).category, input.category);
      return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(object) }] } }] });
    };
    assert.equal((await generateFreshBrief(input)).title, object.title);
    globalThis.fetch = async () => new Response("", { status: 429 });
    await assert.rejects(generateFreshBrief(input), e => e instanceof FreshBriefError && e.kind === "provider_http" && e.status === 429);
  } finally {
    globalThis.fetch = original;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
  }
});

const recentBriefs = [{ title: object.title, goal: object.details.goal, scenario: object.scenario }];
const distinct = {
  ...object,
  title: "رحلة طلب أول وجبة لطالب مغترب",
  scenario: "أنا ببيع وجبات جاهزة في نفس المطبخ. عملاء السكن الطلابي بيشوفوا الصور بس مش بياخدوا بالهم من مسببات الحساسية. محتاج بوستات تخلي الاختيار واضح وآمن قبل الدفع.",
  audience: "طلاب سكن الجامعة اللي بيطلبوا لأول مرة",
  details: { ...object.details, goal: "تقليل الأسئلة عن مسببات الحساسية قبل الدفع" },
};

test("a repeated sector or a repeated generic title/goal alone is not a duplicated project", () => {
  assert.equal(parseFreshBrief(JSON.stringify(distinct), { ...input, recentBriefs }).title, distinct.title);
  const sameTitle = { ...distinct, title: object.title };
  assert.equal(parseFreshBrief(JSON.stringify(sameTitle), { ...input, recentBriefs }).scenario, distinct.scenario);
  const sameGoal = { ...distinct, details: { ...distinct.details, goal: object.details.goal } };
  assert.equal(parseFreshBrief(JSON.stringify(sameGoal), { ...input, recentBriefs }).scenario, distinct.scenario);
  const differentContext = { ...sameGoal, title: object.title };
  assert.equal(parseFreshBrief(JSON.stringify(differentContext), { ...input, recentBriefs }).scenario, distinct.scenario);
});

test("rejects an exact copy, renamed copy, and near rerelease in the same context", () => {
  for (const brief of [
    object,
    { ...object, title: "فكرة تانية خالص" },
    { ...object, scenario: object.scenario.replaceAll("ناس", "عملاء"), details: { ...object.details, goal: object.details.goal.replace("طلبات", "حجوزات") } },
  ]) {
    assert.throws(() => parseFreshBrief(JSON.stringify(brief), { ...input, recentBriefs }), /duplicate/);
  }
});

test("retries a duplicate once with a new direction and no raw history, or returns explicit repeat", async (t) => {
  const original = globalThis.fetch, oldKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "mock-credential";
  t.after(() => {
    globalThis.fetch = original;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
  });
  const calls: RequestInit[] = [];
  let responses = [object, distinct];
  globalThis.fetch = async (_url, init) => {
    calls.push(init!);
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(responses.shift()) }] } }] });
  };
  assert.equal((await generateFreshBrief({ ...input, recentBriefs })).title, distinct.title);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].signal, calls[1].signal);
  const payloads = calls.map(call => JSON.parse(String(call.body)));
  assert.notEqual(payloads[0].systemInstruction.parts[0].text, payloads[1].systemInstruction.parts[0].text);
  for (const call of calls) {
    assert.doesNotMatch(String(call.body), /اشتراك غدا للفرق الصغيرة|زيادة طلبات تجارب|recentBriefs/);
  }

  calls.length = 0;
  responses = [object, object];
  await assert.rejects(generateFreshBrief({ ...input, recentBriefs }), /duplicate/);
  assert.equal(calls.length, 2);

  calls.length = 0;
  globalThis.fetch = async (_url, init) => {
    calls.push(init!);
    if (calls.length === 2) return new Response("", { status: 503 });
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(object) }] } }] });
  };
  await assert.rejects(generateFreshBrief({ ...input, recentBriefs }), /provider_busy/);
  assert.equal(calls.length, 2, "the novelty retry and 503 share a total ceiling");
});
