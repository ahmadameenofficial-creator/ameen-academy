// npx tsx --test scripts/test-work-comment-email.cjs  (كل حاجة وهمية: مفيش قاعدة بيانات ولا إيميل بيتبعت)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");

test("team comment emails: who gets one, how often, what is inside, and the stop link", async () => {
  process.env.AUTH_SECRET = "only-local-fixture";
  process.env.RESEND_API_KEY = "only-local-fixture";
  process.env.NEXT_PUBLIC_APP_URL = "https://site.test";
  const original = Module._load;
  let scheduled = [], sent = [], devices = 0, banned = false;
  const notes = [], logs = [];
  Module._load = function (specifier, ...args) {
    if (specifier === "next/server") return { after: (cb) => scheduled.push(cb) };
    if (specifier === "resend") return { Resend: class { emails = { send: async (m) => { sent.push(m); return { error: null }; } }; } };
    if (specifier === "web-push") return { setVapidDetails() {} };
    if (specifier === "@/lib/prisma") return { prisma: {
      notification: {
        create: async ({ data }) => { notes.push({ ...data, createdAt: new Date() }); return data; },
        count: async ({ where: w }) => notes.filter((n) => n.userId === w.userId && n.link === w.link && n.createdAt >= w.createdAt.gte && n.metadata?.emailed).length,
      },
      pushSubscription: { count: async () => devices, findMany: async () => [] },
      user: { findUnique: async () => ({ email: "student@mail.test", isBanned: banned }) },
      auditLog: { findFirst: async ({ where: w }) => logs.filter((l) => l.userId === w.userId).at(-1) ?? null, create: async ({ data }) => { logs.push(data); } },
    } };
    return original.call(this, specifier, ...args);
  };
  try {
    const { notifyWorkComment } = require("../src/lib/notifications.ts");
    const prefs = require("../src/lib/comment-email-prefs.ts");
    const comment = async (workId, over = {}) => {
      scheduled = []; sent = [];
      await notifyWorkComment({ userId: "s1", kind: "work", actor: { name: "أحمد أمين", isTeam: true }, text: "الخط <b>قوي</b>\nكبّر اللوجو",
        work: { id: workId, title: "لوجو", imageUrl: "https://x.public.blob.vercel-storage.com/a.png" }, ...over });
      for (const run of scheduled) await run();
      return sent.length;
    };
    assert.equal(await comment("w0", { actor: { name: "طالب", isTeam: false } }), 0, "تعليق طالب: من غير إيميل");
    assert.equal(await comment("w0"), 1, "تعليق طالب قبله ميمنعش إيميل الفريق");
    const mail = sent[0];
    if (process.env.PREVIEW) fs.writeFileSync(process.env.PREVIEW, mail.html);
    assert.equal(mail.subject, "أحمد أمين علّق على تصميمك");
    assert.ok(mail.html.includes("&#60;b&#62;قوي") && !mail.html.includes("<b>قوي"));
    assert.ok(mail.html.includes("/_next/image?url=https%3A%2F%2Fx.public") && mail.html.includes("https://site.test/brief/submissions/w0#comments"));
    assert.equal(await comment("w0"), 0, "نفس اليوم ونفس العمل: مرة واحدة");
    assert.equal(await comment("w1"), 1, "عمل تاني: إيميل تاني");
    notes.forEach((n) => { n.createdAt = new Date(Date.now() - 25 * 3600e3); });
    assert.equal(await comment("w0"), 1, "بعد يوم: ينفع تاني");
    devices = 1; assert.equal(await comment("w2"), 0, "مفعّل الإشعارات"); devices = 0;
    banned = true; assert.equal(await comment("w3"), 0, "محظور"); banned = false;

    const stop = new URL(mail.headers["List-Unsubscribe"].slice(1, -1));
    assert.equal(stop.pathname, "/api/email/comments");
    assert.equal(prefs.isValidCommentEmailToken("s1", stop.searchParams.get("t")), true);
    assert.equal(prefs.isValidCommentEmailToken("s2", stop.searchParams.get("t")), false, "اللينك لصاحبه بس");
    assert.equal(prefs.isValidCommentEmailToken("s1", "x"), false);
    await prefs.setCommentEmails("s1", false);
    assert.equal(await comment("w4"), 0, "وقّف الإيميلات");
    await prefs.setCommentEmails("s1", true);
    assert.equal(await comment("w5"), 1, "رجّعها");
  } finally { Module._load = original; }
});
