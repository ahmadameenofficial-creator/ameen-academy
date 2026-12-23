import { prisma } from "@/lib/prisma";
import type { NotificationType } from "@prisma/client";
import { after } from "next/server";
import { sendPushToUser, broadcastPush, type PushPayload } from "@/lib/push";

// ============ نظام الإشعارات الموحّد ============
// كل إشعار شخصي بيتسجّل in-app + بيطير Web Push لكل أجهزة المستخدم.
// الإشعارات الجماعية (بوست/كورس/مقال جديد) push فقط — عشان منملاش
// جدول الإشعارات بآلاف الصفوف المكررة، والمحتوى أصلاً ظاهر في الموقع.

/** قصّ النص لمعاينة قصيرة تليق بالإشعار */
function snippet(text: string, max = 90) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

export async function createNotification({
  userId,
  type,
  title,
  message,
  link,
  push,
}: {
  userId: string;
  type: NotificationType;
  title: string;
  message?: string;
  link?: string;
  /** نص الإشعار على الجهاز، للمحتوى العام بس. من غيره بيطلع نص عام من غير تفاصيل. */
  push?: PushPayload;
}) {
  const notification = await prisma.notification.create({
    data: { userId, type, title, message, link },
  });

  // الـ push بيتجدول بعد الرد (after) — مش بيعطّل ولا بيتقتل على Vercel
  // Private names, previews, payment information and certificate codes stay in-app.
  const mobileTitle = type === "MESSAGE" ? "رسالة جديدة" : "إشعار جديد";
  const mobileLink = type === "MESSAGE" ? "/community/messages" : type === "COMMENT" ? "/community" : "/dashboard";
  sendPushToUser(userId, push ?? {
    title: mobileTitle,
    body: "افتح أكاديمية أمين عشان تشوف التفاصيل.",
    link: mobileLink,
    tag: type,
  });

  return notification;
}

/** Wait for the in-app write during the request, without failing an already saved action. */
export async function settleNotifications(...writes: Promise<unknown>[]) {
  const results = await Promise.allSettled(writes);
  const failed = results.filter((result) => result.status === "rejected").length;
  if (failed) console.error("[notifications] in-app writes failed", { count: failed });
}

// ============ إشعارات شخصية ============

export async function notifyPaymentApproved(userId: string, courseTitle: string) {
  return createNotification({
    userId,
    type: "PAYMENT_SUCCESS",
    title: "اشتراكك اتفعّل",
    message: `دفعتك اتأكدت — كورس "${courseTitle}" مفتوح قدامك دلوقتي. يلا نبدأ`,
    link: "/dashboard",
  });
}

export async function notifyNewComment(
  postOwnerId: string,
  commenterName: string,
  commentText?: string
) {
  return createNotification({
    userId: postOwnerId,
    type: "COMMENT",
    title: `${commenterName} علّق على منشورك`,
    message: commentText ? `"${snippet(commentText)}"` : "خش شوف قال إيه ورد عليه",
    link: "/community",
  });
}

export async function notifyCommentReply(
  parentCommentOwnerId: string,
  replierName: string,
  replyText?: string
) {
  return createNotification({
    userId: parentCommentOwnerId,
    type: "COMMENT",
    title: `${replierName} ردّ على تعليقك`,
    message: replyText ? `"${snippet(replyText)}"` : "في رد جديد مستنيك",
    link: "/community",
  });
}

/** تعليق أو رد على عمل منشور في معرض الطلبة: جرس + إشعار جهاز، وإيميل لو مفيش جهاز متفعّل */
export async function notifyWorkComment({ userId, kind, workId, workTitle, actorName, text }: {
  userId: string;
  kind: "work" | "reply";
  workId: string;
  workTitle: string;
  actorName: string;
  text: string;
}) {
  const link = `/brief/submissions/${workId}#comments`;
  const title = kind === "work" ? `${actorName} علّق على تصميمك` : `${actorName} ردّ على تعليقك`;
  const [devices, unread] = await Promise.all([
    prisma.pushSubscription.count({ where: { userId } }),
    prisma.notification.count({ where: { userId, link, isRead: false } }),
  ]);
  await createNotification({
    userId,
    type: "COMMENT",
    title,
    message: `"${snippet(text)}"`,
    link,
    // المعرض عام، فالنص نفسه ينفع يظهر على شاشة الموبايل
    push: { title, body: snippet(text, 140), link, tag: `work:${workId}`, urgent: true },
  });
  // إيميل واحد لكل عمل لحد ما يفتح الإشعار، عشان التعليقات الكتير متبقاش إزعاج
  if (devices || unread) return;
  after(async () => {
    try {
      const { sendWorkCommentEmail } = await import("@/lib/email");
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, isBanned: true } });
      if (user && !user.isBanned) await sendWorkCommentEmail(user.email, { title, text: snippet(text, 400), workTitle, link });
    } catch {
      console.error("[notifications] work comment email failed");
    }
  });
}

// ============ إشعارات جماعية (push فقط — لكل المشتركين) ============

// مهلة بين إشعارات البوستات — عشان الكوميونتي النشط ميتحوّلش لمدفع سبام
// والناس تشيل إذن الإشعارات (اللي مبيرجعش تاني)
const POST_BROADCAST_COOLDOWN_MIN = 30;

/** أي حد نشر بوست في الكوميونتي — بيوصل للكل ما عدا صاحب البوست */
export async function broadcastNewPost(
  authorId: string,
  authorName: string,
  postContent: string,
  hasImage = false
) {
  // العضوية في إشعارات الهاتف لا تعني الاشتراك في تنبيهات كل منشور.
  if (process.env.PUSH_COMMUNITY_BROADCASTS !== "true") return;

  // Enabling device notifications must not opt an account into routine feed broadcasts.
  if (process.env.PUSH_COMMUNITY_BROADCASTS !== "true") return;

  // لو اتنشر بوست تاني خلال آخر نص ساعة يبقى الناس لسه واخدة إشعار — نسكت
  // (البوست الحالي نفسه محسوب، عشان كده الحد أكبر من 1)
  const since = new Date(Date.now() - POST_BROADCAST_COOLDOWN_MIN * 60 * 1000);
  const recentPosts = await prisma.post.count({
    where: { isDeleted: false, createdAt: { gte: since } },
  });
  if (recentPosts > 1) return;

  broadcastPush(
    {
      title: `${authorName} نشر في الكوميونتي`,
      body: postContent.trim()
        ? `"${snippet(postContent)}"`
        : hasImage
          ? "شارك صورة جديدة — خش شوفها"
          : "",
      link: "/community",
      tag: "community-post", // البوستات المتتالية بتستبدل بعضها — مفيش إزعاج
    },
    { excludeUserId: authorId }
  );
}

/** كورس جديد نزل — أهم إشعار بيزنس في المنصة */
export async function broadcastNewCourse(courseTitle: string, courseSlug: string) {
  return broadcastPush({
    title: "كورس جديد نزل على المنصة",
    body: `"${courseTitle}" متاح من دلوقتي — خش شوفه قبل ما السعر يتغير`,
    link: `/courses/${courseSlug}`,
    tag: "new-course",
  });
}

/** مقال جديد على المدونة */
export async function broadcastNewArticle(articleTitle: string, articleSlug: string) {
  return broadcastPush({
    title: "مقال جديد مستنيك",
    body: snippet(articleTitle, 100),
    link: `/blog/${articleSlug}`,
    tag: "new-article",
  });
}
