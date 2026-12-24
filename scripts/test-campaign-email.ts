// npx tsx scripts/test-campaign-email.ts  (من غير قاعدة بيانات ولا إرسال)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { renderCampaignHtml } from "../src/lib/campaign-email";
import { campaignName, contentSchema, isOwnFile, recipientsSchema } from "../src/lib/campaign-input";
import { splitEmails } from "../src/lib/campaign-limits";
import { BUILT_IN_TEMPLATES, unfinished } from "../src/lib/email-templates";

const blob = "https://abc.public.blob.vercel-storage.com/email/x.pdf";
const base = { subject: "عنوان تجربة", preview: "", body: "أهلاً بيك", buttonText: "", buttonUrl: "" };

for (const t of BUILT_IN_TEMPLATES) assert.ok(contentSchema.safeParse(t.content).success, t.id);
assert.equal(unfinished(BUILT_IN_TEMPLATES[0].content), null);
assert.equal(unfinished({ ...base, body: "أهلاً [الاسم]،" }), "[الاسم]");

assert.deepEqual(splitEmails("A@x.com, b@y.co\nb@y.co؛ bad@ c"), { valid: ["a@x.com", "b@y.co"], invalid: ["bad@", "c"] });
assert.deepEqual(recipientsSchema.parse(["A@x.com", "a@x.com"]), ["a@x.com"]);
assert.equal(recipientsSchema.safeParse([]).success, false);
assert.equal(recipientsSchema.safeParse(Array.from({ length: 21 }, (_, i) => `u${i}@x.com`)).success, false);

assert.ok(isOwnFile(blob));
for (const bad of ["https://evil.com/email/x.pdf", "https://abc.public.blob.vercel-storage.com/uploads/x.pdf", "http://abc.public.blob.vercel-storage.com/email/x.pdf", "x"]) assert.equal(isOwnFile(bad), false, bad);
const file = { name: "دليل.pdf", url: blob, size: 2048 };
const ok = (over: object) => contentSchema.safeParse({ ...base, ...over }).success;
assert.ok(ok({ files: [file] }));
assert.equal(ok({ files: Array(4).fill({ ...file, size: 4 * 1024 * 1024 }) }), false, "أكبر من 15 ميجا");
assert.equal(ok({ buttonText: "افتح" }), false, "زرار من غير رابط");
assert.equal(ok({ buttonText: "افتح", buttonUrl: "javascript:alert(1)" }), false);

// نفس بصمة النظام القديم، عشان اللي اتبعت قبل كده ميتبعتش تاني
const old = contentSchema.parse(BUILT_IN_TEMPLATES[0].content);
const hash = createHash("sha256").update(JSON.stringify([old.subject, old.preview, old.body, old.buttonText, old.buttonUrl])).digest("hex").slice(0, 16);
assert.equal(campaignName(old), `site-${hash}`);
assert.equal(campaignName({ ...old, design: "banner" }), campaignName(old), "الشكل لوحده مش رسالة جديدة");
assert.notEqual(campaignName({ ...old, files: [file] }), campaignName(old));

const mail = { ...base, subject: "<b>س</b>", items: [{ title: "<img>", text: "", url: "https://ameen.academy/blog/a", image: "" }], files: [file] };
for (const design of ["classic", "banner", "letter"] as const) {
  const all = renderCampaignHtml({ ...mail, design }, "{{{RESEND_UNSUBSCRIBE_URL}}}", true);
  assert.ok(all.includes("{{{RESEND_UNSUBSCRIBE_URL}}}") && all.includes(`${blob}?download=1`) && !all.includes("<img>") && !all.includes("<b>س"));
  const direct = renderCampaignHtml({ ...mail, design }, null);
  assert.ok(!direct.includes(blob) && !direct.includes("إلغاء الاشتراك") && !direct.includes("عندك حساب"));
}
// الصورة: من صور الموقع أو مرفوعة من الصفحة بس، والتوقيع بيظهر بصورة أحمد
assert.ok(ok({ hero: "https://ameen.academy/images/email/course.jpg" }) && ok({ hero: blob }));
assert.equal(ok({ hero: "https://evil.com/x.jpg" }), false);
assert.ok(renderCampaignHtml(BUILT_IN_TEMPLATES[0].content, null).includes("ahmed.jpg"));
assert.ok(!renderCampaignHtml(base, null).includes("ahmed.jpg"));
console.log("ok");
