import assert from "node:assert/strict";
import test from "node:test";
import { generateFreshBrief, parseFreshBrief } from "./fresh";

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
  assert.throws(() => parseFreshBrief(raw, { ...input, recent: [object.clientBusiness] }), /duplicate/);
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
    await assert.rejects(generateFreshBrief(input), /429/);
  } finally {
    globalThis.fetch = original;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
  }
});
