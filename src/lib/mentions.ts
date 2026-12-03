import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendPushToUser } from "@/lib/push";
import { rateLimit } from "@/lib/rate-limit";
import { containsMention, MAX_MENTIONS, mentionDisplayName, normalizeMention, type MentionMember, type MentionScope } from "@/lib/mention-text";

const ID = /^[A-Za-z0-9_-]{8,40}$/;
export const mentionIdsSchema = z.array(z.string().regex(ID)).max(MAX_MENTIONS).optional();

function visibleMembers(scope: MentionScope): Prisma.UserWhereInput {
  return {
    isBanned: false,
    ...(scope === "gallery"
      ? { briefSubmissions: { some: { status: "PUBLISHED", brief: { isPublished: true } } } }
      : { OR: [
        { posts: { some: { isDeleted: false, courseId: null } } },
        { comments: { some: {
          isDeleted: false, post: { isDeleted: false, courseId: null },
          OR: [{ parentId: null }, { parent: { isDeleted: false } }],
        } } },
      ] }),
  };
}

function safeMember(user: MentionMember): MentionMember[] {
  const name = mentionDisplayName(user.name);
  return name ? [{ id: user.id, name }] : [];
}

export async function suggestMentionMembers(
  scope: MentionScope,
  actorId: string,
  query: string,
  db: Pick<Prisma.TransactionClient, "user"> = prisma,
): Promise<MentionMember[]> {
  const name = query.trim().replace(/\s+/gu, " ");
  if (!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '’-]{1,47}$/u.test(name)) return [];
  const people = await db.user.findMany({
    where: { ...visibleMembers(scope), id: { not: actorId }, name: { startsWith: name, mode: "insensitive" } },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 10,
  });
  return people.flatMap(safeMember).slice(0, 6);
}

type MentionDelivery = { id: string; userId: string; title: string; link: string | null };
type NotifyMentionsOptions = {
  scope: MentionScope;
  actorId: string;
  content: string;
  mentionIds?: string[];
  excludeUserIds?: string[];
  href: string;
  db?: Pick<Prisma.TransactionClient, "user" | "notification">;
};

function allowedHref(scope: MentionScope, path: string) {
  return scope === "gallery"
    ? /^\/brief\/submissions\/[A-Za-z0-9_-]{8,40}(?:#[A-Za-z0-9_-]{1,80})?$/.test(path)
    : /^\/community(?:\?post=[A-Za-z0-9_-]{8,40})?(?:#[A-Za-z0-9_-]{1,80})?$/.test(path);
}

export function pushMentionNotifications(delivered: readonly MentionDelivery[]) {
  for (const notice of delivered) {
    sendPushToUser(notice.userId, {
      title: notice.title,
      link: notice.link || "/community",
      tag: "mention:" + notice.id,
    });
  }
}

export async function notifyMentions(
  { scope, actorId, content, mentionIds, excludeUserIds = [], href, db }: NotifyMentionsOptions,
): Promise<MentionDelivery[]> {
  if (!content.includes("@") || !allowedHref(scope, href)) return [];
  const excluded = new Set([actorId, ...excludeUserIds]);
  const ids = [...new Set(mentionIds ?? [])].filter(id => ID.test(id) && !excluded.has(id)).slice(0, MAX_MENTIONS);
  if (!ids.length || !rateLimit("mention-delivery:" + actorId, { limit: 8, windowSeconds: 600 }).success) return [];
  const client = db ?? prisma;
  const visible = (await client.user.findMany({
    where: { ...visibleMembers(scope), id: { in: ids } },
    select: { id: true, name: true },
    take: MAX_MENTIONS,
  })).flatMap(safeMember);
  const seenNames = new Set<string>();
  const people = ids.flatMap(id => {
    const member = visible.find(person => person.id === id);
    if (!member || !containsMention(content, member.name)) return [];
    const name = normalizeMention(member.name);
    if (seenNames.has(name)) return [];
    seenNames.add(name);
    return [member];
  });
  const title = scope === "gallery" ? "حد عمل لك منشن في معرض الأعمال" : "حد عمل لك منشن في المجتمع";
  const writes = people.map(person => client.notification.create({
    data: { userId: person.id, type: "COMMENT", title, link: href, metadata: { kind: "mention" } },
    select: { id: true, userId: true, title: true, link: true },
  }));
  const delivered = db ? await Promise.all(writes)
    : (await Promise.allSettled(writes)).flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  // A caller-owned transaction must schedule push only after it commits.
  if (!db) pushMentionNotifications(delivered);
  return delivered;
}
