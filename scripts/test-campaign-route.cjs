// npx tsx --test scripts/test-campaign-route.cjs  (كل حاجة وهمية: مفيش قاعدة بيانات ولا إيميل بيتبعت)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

test("email page API: direct, test and broadcast sending", async () => {
  process.env.AUTH_SECRET = "only-local-fixture";
  process.env.RESEND_API_KEY = "only-local-fixture";
  process.env.NEXT_PUBLIC_APP_URL = "https://site.test";
  const original = Module._load;
  const sent = [], logs = [], broadcasts = [], updates = [], released = [];
  let staff = { user: { id: "admin", email: "admin@mail.test" } };
  const ok = (data) => ({ data, error: null });
  class Resend {
    contacts = {
      get: async ({ email }) => email === "out@mail.test" ? ok({ unsubscribed: true }) : email === "down@mail.test" ? { data: null, error: { name: "rate_limit_exceeded", message: "x" } } : { data: null, error: { name: "not_found", message: "x" } },
      list: async () => ok({ data: [{ id: "c1", email: "student@mail.test", unsubscribed: false }], has_more: false }),
    };
    segments = { list: async () => ok({ data: [{ id: "seg", name: "ameen-academy-users" }] }) };
    emails = { send: async (m, o) => { sent.push({ ...m, key: o?.idempotencyKey }); return ok({ id: "m" }); } };
    broadcasts = {
      list: async () => ok({ data: broadcasts }),
      create: async (b) => { broadcasts.push({ id: "b1", status: "draft", ...b }); return ok({ id: "b1" }); },
      update: async (id, b) => { updates.push(b); return ok({ id }); },
      send: async (id) => { released.push(id); return ok({ id }); },
    };
  }
  Module._load = function (specifier, ...args) {
    if (specifier === "resend") return { Resend };
    if (specifier === "next/server") return { NextResponse: Response };
    if (specifier === "@/lib/audit") return { auditLog: (l) => logs.push(l) };
    if (specifier === "@/lib/admin-api") return { requireAdminApi: async () => staff, unauthorized: () => Response.json({}, { status: 401 }), badRequest: (error) => Response.json({ error }, { status: 400 }) };
    if (specifier === "@/lib/prisma") return { prisma: {
      user: { findMany: async ({ where: w }) => w.email ? [{ id: "s1", email: "student@mail.test" }, { id: "s2", email: "tips@mail.test" }].filter((u) => w.email.in.includes(u.email)) : [{ email: "student@mail.test" }] },
      auditLog: { findFirst: async ({ where: w }) => w.userId === "s2" ? { action: "email.tips.off" } : null },
    } };
    return original.call(this, specifier, ...args);
  };
  const realTimeout = global.setTimeout;
  global.setTimeout = (fn) => realTimeout(fn, 0);
  try {
    const { POST } = require("../src/app/api/admin/email/route.ts");
    const call = async (body) => { const r = await POST(new Request("https://site.test", { method: "POST", body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
    const content = { subject: "عنوان تجربة", preview: "", body: "أهلاً بيك", buttonText: "", buttonUrl: "", files: [{ name: "دليل.pdf", url: "https://a.public.blob.vercel-storage.com/email/x.pdf", size: 10 }] };
    const requestId = "3b241101-e2bb-4255-8caf-4136c566a962";

    const direct = await call({ action: "direct", requestId, to: ["Student@mail.test", "new@mail.test", "out@mail.test", "tips@mail.test", "down@mail.test"], content });
    assert.deepEqual(direct.body, { sent: ["student@mail.test", "new@mail.test"], skipped: ["out@mail.test", "tips@mail.test"], failed: ["down@mail.test"] });
    assert.deepEqual(sent.map((m) => m.to), ["student@mail.test", "new@mail.test"], "رسالة منفصلة لكل واحد");
    assert.equal(sent[0].attachments[0].filename, "دليل.pdf");
    assert.ok(sent[0].headers["List-Unsubscribe"].includes("u=s1") && !sent[1].headers);
    assert.equal(sent[0].key, `direct/${requestId}/student@mail.test`);
    assert.equal(logs[0].action, "email.direct");

    assert.equal((await call({ action: "direct", requestId, to: ["a@b.co"], content: { ...content, body: "أهلاً [الاسم]" } })).status, 400);
    assert.equal((await call({ action: "direct", requestId, to: ["مش إيميل"], content })).status, 400);

    sent.length = 0;
    await call({ action: "test", audience: "emails", content });
    await call({ action: "test", audience: "all", content });
    assert.ok(sent.every((m) => m.to === "admin@mail.test") && sent[0].attachments && !sent[1].attachments && sent[1].html.includes("x.pdf?download=1"));

    assert.equal((await call({ action: "send", expected: 2, content })).status, 409, "العدد اتغيّر");
    assert.equal((await call({ action: "send", expected: 1, content })).status, 200);
    assert.ok(broadcasts[0].html.includes("{{{RESEND_UNSUBSCRIBE_URL}}}") && broadcasts[0].html.includes("x.pdf?download=1"));
    await call({ action: "send", expected: 1, content: { ...content, design: "banner" } });
    assert.equal(updates.length, 1, "المسودة بتتحدّث بالشكل الجديد");
    broadcasts[0].status = "sent";
    assert.equal((await call({ action: "send", expected: 1, content })).status, 409, "متتبعتش مرتين");
    assert.equal(released.length, 2);

    // كتاب محمي: كل واحد بياخد نسخة مختلفة، ومينفعش يتبعت للكل أو من غير الملف
    const { PDFDocument } = require("pdf-lib");
    const pdf = await PDFDocument.create();
    pdf.addPage(); pdf.addPage([842, 595]);
    const bytes = await pdf.save();
    const realFetch = global.fetch;
    global.fetch = async () => new Response(bytes);
    try {
      const book = { ...content, protect: true };
      sent.length = 0;
      const run = () => call({ action: "direct", requestId, to: ["one@mail.test", "two@mail.test"], content: book });
      await run(); await run();
      const files = sent.map((m) => m.attachments[0].content);
      assert.ok(files[0].equals(files[2]), "إعادة المحاولة لازم تبعت نفس الملف بالظبط");
      assert.ok(!files[0].equals(files[1]));
      const copy = await PDFDocument.load(files[1], { updateMetadata: false });
      assert.equal(copy.getPageCount(), 2);
      assert.ok(copy.getSubject().includes("two@mail.test"));
      assert.equal((await call({ action: "direct", requestId, to: ["a@b.co"], content: { ...book, files: [] } })).status, 400);
      assert.equal((await call({ action: "send", expected: 1, content: book })).status, 400);
    } finally {
      global.fetch = realFetch;
    }

    staff = null;
    assert.equal((await call({ action: "direct", requestId, to: ["a@b.co"], content })).status, 401);
  } finally {
    global.setTimeout = realTimeout;
    Module._load = original;
  }
});
