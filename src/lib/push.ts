import webpush from "web-push";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { isTrustedPushEndpoint } from "@/lib/push-endpoint";

function configurePush() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) {
    console.warn("[push] missing VAPID configuration");
    return false;
  }
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:support@ameen.academy", publicKey, privateKey);
    return true;
  } catch {
    console.error("[push] invalid VAPID configuration");
    return false;
  }
}
const pushConfigured = configurePush();
export const isPushConfigured = () => pushConfigured;

export interface PushPayload {
  title: string;
  body?: string;
  link?: string;
  tag?: string;
  /** إشعار شخصي: يصحّي الموبايل، ويرن تاني حتى لو بيستبدل إشعار بنفس الـ tag */
  urgent?: boolean;
}

const subscriptionSelect = { id: true, endpoint: true, p256dh: true, auth: true, userId: true } as const;
interface StoredSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userId: string;
}

async function deliver(sub: StoredSubscription, payload: PushPayload) {
  if (!isTrustedPushEndpoint(sub.endpoint)) return "invalid-endpoint";
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 24, timeout: 6500, ...(payload.urgent ? { urgency: "high" as const } : {}) }
    );
    return "delivered";
  } catch (error) {
    const status = (error as { statusCode?: number })?.statusCode;
    if (status === 404 || status === 410) {
      try {
        // Do not delete an endpoint rebound to a new user or refreshed while this send was in flight.
        await prisma.pushSubscription.deleteMany({ where: { ...sub } });
        return "expired";
      } catch {
        return "expired-cleanup-failed";
      }
    }
    // Do not log provider errors themselves: they may contain endpoints or credentials.
    return typeof status === "number" ? `http-${status}` : "provider-error";
  }
}

async function deliverBatch(subs: StoredSubscription[], payload: PushPayload) {
  const results: Record<string, number> = {};
  const batchSize = 25;
  for (let i = 0; i < subs.length; i += batchSize) {
    const batch = await Promise.all(subs.slice(i, i + batchSize).map((sub) => deliver(sub, payload)));
    for (const result of batch) results[result] = (results[result] || 0) + 1;
  }
  const { delivered = 0, expired = 0, ...failures } = results;
  if (Object.keys(failures).length) console.warn("[push] delivery issues", { delivered, expired, failures });
}

function scheduleDelivery(payload: PushPayload, where: { userId?: string | { not: string } }) {
  if (!pushConfigured) return;
  try {
    after(async () => {
      try {
        const subs = await prisma.pushSubscription.findMany({ where, select: subscriptionSelect });
        if (subs.length) await deliverBatch(subs, payload);
      } catch {
        console.error("[push] could not load subscriptions or complete delivery");
      }
    });
  } catch {
    // The in-app notification is still durable if scheduling outside a request context fails.
    console.error("[push] could not schedule delivery");
  }
}

export function sendPushToUser(userId: string, payload: PushPayload) {
  scheduleDelivery(payload, { userId });
}

export function broadcastPush(payload: PushPayload, options?: { excludeUserId?: string }) {
  scheduleDelivery(payload, options?.excludeUserId ? { userId: { not: options.excludeUserId } } : {});
}
