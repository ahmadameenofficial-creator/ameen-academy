// npx tsx --test scripts/test-onboarding-emails.cjs  (كل حاجة وهمية: مفيش قاعدة بيانات ولا إيميل بيتبعت)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

test("onboarding emails: right person, right time, once, and honours unsubscribe", async () => {
  process.env.AUTH_SECRET = "only-local-fixture";
  process.env.RESEND_API_KEY = "only-local-fixture";
  const original = Module._load;
  const DAY = 864e5, base = Date.parse("2026-12-24T12:00:00+02:00");
  const user = (id, over = {}) => ({ id, email: `${id}@mail.test`, role: "STUDENT", isBanned: false, createdAt: new Date(base), started: false, solved: false, ...over });
  const users = [user("new"), user("started", { started: true, solved: true }), user("off"), user("unsub"), user("banned", { isBanned: true }), user("team", { role: "INSTRUCTOR" }), user("old", { createdAt: new Date(base - DAY) })];
  const logs = [{ userId: "off", action: "email.tips.off", createdAt: new Date(base) }], sent = [];
  const auditLog = {
    findFirst: async ({ where: w }) => logs.filter((l) => l.userId === w.userId && (w.action.in ?? [w.action]).includes(l.action)).at(-1) ?? null,
    findMany: async ({ where: w }) => logs.filter((l) => l.action === w.action && l.createdAt >= w.createdAt.gte),
    create: async ({ data }) => logs.push({ ...data, createdAt: clock }),
  };
  const prisma = {
    auditLog, $executeRaw: async () => 0, $transaction: (cb) => cb(prisma),
    user: { findMany: async ({ where: w, take }) => users.filter((u) =>
      u.role === w.role && u.isBanned === w.isBanned && u.createdAt >= w.createdAt.gte && u.createdAt <= w.createdAt.lte &&
      !w.id.notIn.includes(u.id) && !(w.progress && u.started) && !(w.briefSubmissions && u.solved)).slice(0, take) },
  };
  let clock;
  Module._load = function (specifier, ...args) {
    if (specifier === "resend") return { Resend: class {
      contacts = { get: async ({ email }) => ({ data: { unsubscribed: email.startsWith("unsub") } }) };
      emails = { send: async (m) => { sent.push(m); return { error: null }; } };
    } };
    if (specifier === "@/lib/prisma") return { prisma };
    return original.call(this, specifier, ...args);
  };
  try {
    const { sendOnboardingEmails, ONBOARDING_STEPS } = require("../src/lib/onboarding-emails.ts");
    const run = async (days) => { sent.length = 0; clock = new Date(base + days * DAY); await sendOnboardingEmails(clock); return sent.map((m) => m.to); };
    assert.deepEqual(await run(1), [], "بدري");
    assert.deepEqual(await run(2), ["new@mail.test"], "يومين");
    assert.equal(sent[0].subject, ONBOARDING_STEPS[0].content.subject);
    assert.ok(sent[0].headers["List-Unsubscribe"].includes("/api/email/tips?u=new&t=") && sent[0].html.includes("/email/tips?u=new") && sent[0].html.includes("/start"));
    assert.deepEqual(await run(2), [], "مرة واحدة بس");
    assert.deepEqual(await run(3), []);
    assert.deepEqual(await run(7), ["new@mail.test"], "إيميل البريف");
    assert.ok(sent[0].html.includes("/brief/generate"));
    assert.deepEqual(await run(8), []);
  } finally { Module._load = original; }
});
