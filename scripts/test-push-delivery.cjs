const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

test("private data stays in-app; personal send handles stale endpoints, provider failures and quiet feed", async () => {
  const original = Module._load;
  const scheduled = [], sent = [], removed = [], records = [];
  const good = { id: "good", userId: "first", endpoint: "https://fcm.googleapis.com/example/good", p256dh: "test", auth: "test" };
  const expired = { ...good, id: "expired", endpoint: "https://web.push.apple.com/example/expired" };
  const temporary = { ...good, id: "temp", endpoint: "https://updates.push.services.mozilla.com/wpush/v2/temporary" };
  const unrelated = { ...good, id: "unrelated", endpoint: "https://another.googleapis.com/fixture" };
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => { warnings.push(args); };
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "only-local-fixture";
  process.env.VAPID_PRIVATE_KEY = "only-local-fixture";
  delete process.env.PUSH_COMMUNITY_BROADCASTS;
  Module._load = function (specifier, ...args) {
    if (specifier === "next/server") return { after: (callback) => scheduled.push(callback) };
    if (specifier === "@/lib/prisma") return {
      prisma: {
        notification: { create: async ({ data }) => { records.push(data); return { id: "record", ...data }; } },
        pushSubscription: {
          findMany: async ({ where }) => {
            assert.equal(where.userId, "first");
            return [good, expired, temporary, unrelated];
          },
          deleteMany: async ({ where }) => { removed.push(where); },
        },
        post: { count: async () => assert.fail("ordinary posts must be quiet by default") },
      },
    };
    if (specifier === "web-push") return {
      setVapidDetails() {},
      sendNotification: async (sub, payload, opts) => {
        sent.push({ sub, payload: JSON.parse(payload), opts });
        if (sub.endpoint.includes("expired")) throw { statusCode: 410 };
        if (sub.endpoint.includes("temporary")) throw { statusCode: 503 };
      },
    };
    return original.call(this, specifier, ...args);
  };
  try {
    const { createNotification, broadcastNewPost } = require("../src/lib/notifications.ts");
    const { isTrustedPushEndpoint } = require("../src/lib/push-endpoint.ts");
    await broadcastNewPost("student", "طالب", "بوست عادي");
    await createNotification({ userId: "first", type: "MESSAGE", title: "شخص خاص", message: "رسالة خاصة", link: "/community/messages" });
    assert.equal(records.length, 1);
    assert.equal(records[0].message, "رسالة خاصة");
    assert.equal(scheduled.length, 1);
    await scheduled[0]();
    assert.equal(sent.length, 3);
    assert.ok(sent.every((entry) => entry.payload.title === "رسالة جديدة" && !JSON.stringify(entry.payload).includes("رسالة خاصة") && entry.opts.timeout > 0));
    assert.deepEqual(removed, [expired]);
    assert.deepEqual(warnings[0][1], { delivered: 1, expired: 1, failures: { "http-503": 1, "invalid-endpoint": 1 } });
    assert.equal(isTrustedPushEndpoint("https://wns2.notify.windows.com/example"), true);
    assert.equal(isTrustedPushEndpoint("https://example.com/fixture"), false);
    assert.equal(isTrustedPushEndpoint("https://opaque:fixture@fcm.googleapis.com/example"), false);
  } finally {
    Module._load = original;
    console.warn = warn;
  }
});
