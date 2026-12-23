import type { Prisma } from "@prisma/client";
import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { renderCampaignHtml, type CampaignContent } from "@/lib/campaign-email";
import { emailsOff, emailToken } from "@/lib/comment-email-prefs";

/** مقفول لحد ما أحمد يوافق على النص. true = يبدأ يبعت للي يسجّلوا بعد START_FROM */
export const ONBOARDING_EMAILS_ON = false;
/** اللي سجّلوا قبل كده مبيوصلهمش حاجة من هنا */
const START_FROM = new Date("2026-12-24T00:00:00+02:00");

const DAY = 24 * 60 * 60 * 1000;
const MAX_PER_RUN = 40;
const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://ameen.academy";
const from = process.env.EMAIL_FROM || "Ameen Academy <noreply@ameen.academy>";

interface Step {
  key: string;
  /** بيتبعت بين اليوم الأول والأخير، عشان لو السيرفر وقف يوم محدش ياخد تذكير متأخر */
  days: [number, number];
  who: Prisma.UserWhereInput;
  content: CampaignContent;
}

export const ONBOARDING_STEPS: Step[] = [
  {
    key: "start",
    days: [2, 5],
    who: { progress: { none: {} } },
    content: {
      subject: "أول درس دقيقة واحدة بس",
      preview: "مش محتاج تفضّي يومك عشان تبدأ",
      body: `سجّلت من يومين، ولسه مفتحتش أول درس.

عارف الإحساس: مستني يوم فاضي تبدأ فيه صح. اليوم ده مش بييجي.

أول درس مدته دقيقة. افتحه دلوقتي، ولو معجبكش اقفله.

أحمد أمين`,
      buttonText: "افتح أول درس",
      buttonUrl: `${appUrl}/start`,
    },
  },
  {
    key: "brief",
    days: [7, 11],
    who: { briefSubmissions: { none: {} } },
    content: {
      subject: "عندي ليك عميل، بس مش هيدفع",
      preview: "بريف تدريب يطلع منه شغل للبورتفوليو",
      body: `الفرجة لوحدها مش هتخليك مصمم. محتاج شغل تعرضه.

عندنا بريفات لعملاء افتراضيين: محل، وعيادة، ومطعم. كل واحد عايز حاجة محددة وعنده ممنوعات.

- خد بريف واحد
- صمّمه في ساعتين
- ارفعه وخد رأينا فيه

أحمد أمين`,
      buttonText: "هات أول بريف",
      buttonUrl: `${appUrl}/brief/generate`,
    },
  },
];

const logAction = (key: string) => `email.onboarding.${key}`;

/** بيحجز الدور قبل الإرسال، فلو اتنادى مرتين مع بعض محدش بياخد نفس الإيميل مرتين */
async function claim(userId: string, key: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${logAction(key)}:${userId}`}))`;
    if (await tx.auditLog.findFirst({ where: { userId, action: logAction(key) }, select: { id: true } })) return false;
    await tx.auditLog.create({ data: { userId, action: logAction(key) } });
    return true;
  });
}

export async function sendOnboardingEmails(now = new Date()) {
  if (!ONBOARDING_EMAILS_ON || !process.env.RESEND_API_KEY) return { sent: 0, failed: 0 };
  const resend = new Resend(process.env.RESEND_API_KEY);
  let sent = 0;
  let failed = 0;

  for (const step of ONBOARDING_STEPS) {
    const oldest = new Date(Math.max(now.getTime() - step.days[1] * DAY, START_FROM.getTime()));
    const done = await prisma.auditLog.findMany({ where: { action: logAction(step.key), createdAt: { gte: oldest } }, select: { userId: true } });
    const users = await prisma.user.findMany({
      where: {
        ...step.who,
        role: "STUDENT",
        isBanned: false,
        createdAt: { gte: oldest, lte: new Date(now.getTime() - step.days[0] * DAY) },
        id: { notIn: done.map((d) => d.userId) },
      },
      orderBy: { createdAt: "asc" },
      take: MAX_PER_RUN - sent - failed,
      select: { id: true, email: true },
    });

    for (const user of users) {
      if (await emailsOff("tips", user.id)) continue;
      // اللي لغى الاشتراك من إيميل جماعي قبل كده منبعتلوش
      const contact = await resend.contacts.get({ email: user.email }).catch(() => null);
      if (contact?.data?.unsubscribed) continue;
      if (!(await claim(user.id, step.key))) continue;

      const query = new URLSearchParams({ u: user.id, t: emailToken("tips", user.id) }).toString();
      const { error } = await resend.emails.send({
        from,
        to: user.email,
        subject: step.content.subject,
        headers: {
          "List-Unsubscribe": `<${appUrl}/api/email/tips?${query}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        html: renderCampaignHtml(step.content, `${appUrl}/email/tips?${query.replace("&", "&amp;")}`),
      });
      if (error) {
        failed++;
        console.error("[onboarding]", step.key, error.name);
      } else sent++;
      await new Promise((r) => setTimeout(r, 600)); // حد Resend في الثانية
    }
  }
  return { sent, failed };
}
