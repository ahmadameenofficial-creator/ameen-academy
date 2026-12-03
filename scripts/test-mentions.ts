import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "@prisma/client";
import { containsMention, mentionAtCaret, mentionDisplayName } from "../src/lib/mention-text";
import { mentionIdsSchema, notifyMentions, suggestMentionMembers } from "../src/lib/mentions";

test("the composer handles Arabic names, boundaries, and safe display text", () => {
  assert.deepEqual(mentionAtCaret("كلام @أحمد أ", 12), { start: 5, end: 12, query: "أحمد أ" });
  assert.equal(mentionAtCaret("owner@admin", 11), null);
  assert.equal(mentionAtCaret("@أ", 2), null);
  assert.ok(containsMention("شوف @أحمد أمين، واعمل مراجعة", "أحمد أمين"));
  assert.ok(containsMention("Hey @A. Name (Z)!", "A. Name (Z)"));
  assert.equal(containsMention("owner@أحمد أمين", "أحمد أمين"), false);
  assert.equal(containsMention("شوف @أحمد أمينان", "أحمد أمين"), false);
  assert.equal(mentionDisplayName("alice@example.com"), null);
  assert.equal(mentionIdsSchema.safeParse(Array(6).fill("member0001")).success, false);
});

test("suggestions only query visible scoped participants and return safe name and ID", async () => {
  let lastQuery: Prisma.UserFindManyArgs | undefined;
  const db = {
    user: { findMany: async (query: Prisma.UserFindManyArgs) => {
      lastQuery = query;
      return [{ id: "visible0001", name: "أحمد أمين" }, { id: "badname0001", name: "alice@example.com" }];
    } },
  } as unknown as Pick<Prisma.TransactionClient, "user">;
  assert.deepEqual(await suggestMentionMembers("gallery", "actor0001", "أح", db), [{ id: "visible0001", name: "أحمد أمين" }]);
  assert.deepEqual(lastQuery?.select, { id: true, name: true });
  assert.equal(lastQuery?.where?.isBanned, false);
  assert.deepEqual(lastQuery?.where?.briefSubmissions, { some: { status: "PUBLISHED", brief: { isPublished: true } } });
  assert.deepEqual(lastQuery?.where?.id, { not: "actor0001" });
  lastQuery = undefined;
  assert.deepEqual(await suggestMentionMembers("community", "actor0001", "a_", db), []);
  assert.equal(lastQuery, undefined, "wildcard and directory queries do not hit database");
});

test("verified text, scope, limits and self/dedup restrictions apply before notification", async () => {
  let lookup: Prisma.UserFindManyArgs | undefined;
  const writes: Prisma.NotificationCreateArgs[] = [];
  const db = {
    user: { findMany: async (query: Prisma.UserFindManyArgs) => {
      lookup = query;
      return [
        { id: "visible0001", name: "أحمد أمين" },
        { id: "visible0002", name: "حسن صاحب الشغل" },
        { id: "visible0003", name: "أحمد أمين" },
      ];
    } },
    notification: { create: async (query: Prisma.NotificationCreateArgs) => {
      writes.push(query);
      return { id: "notice0001", userId: query.data.userId, title: query.data.title, link: query.data.link };
    } },
  } as unknown as Pick<Prisma.TransactionClient, "user" | "notification">;
  const args = {
    scope: "community" as const, actorId: "actor0001", content: "@أحمد أمين، رأيك؟",
    mentionIds: ["actor0001", "visible0001", "hidden0001", "visible0003", "visible0002", "visible0001"],
    href: "/community?post=post00001#post-post00001", db,
  };
  const result = await notifyMentions(args);
  assert.deepEqual(result.map(row => row.userId), ["visible0001"]);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data.message, undefined, "notification does not copy comment text");
  assert.deepEqual(lookup?.where?.id, { in: ["visible0001", "hidden0001", "visible0003", "visible0002"] });
  assert.deepEqual(await notifyMentions({ ...args, href: "https://external.invalid" }), []);
  assert.deepEqual(await notifyMentions({ ...args, actorId: "actor0002", mentionIds: ["visible0001"], excludeUserIds: ["visible0001"] }), []);
  assert.equal(writes.length, 1);
});
