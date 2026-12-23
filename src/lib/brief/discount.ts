import type { BriefDetails } from "@/lib/brief/engine";

const PERCENT = /[0-9٠-٩]+\s*[%٪]/g;

/**
 * الرسالة الأساسية فيها خصم واحد؟ يبقى كل بوستات الحملة لازم تقول نفس الرقم.
 * الـ AI كان بيكتب بوستات برقم مختلف عن رسالة القالب، فالطالب بيلاقي رقمين.
 */
export function alignDiscount<T extends Pick<BriefDetails, "keyMessage" | "campaign">>(details: T): T {
  const official = [...new Set(details.keyMessage?.match(PERCENT) ?? [])];
  if (official.length !== 1 || !details.campaign?.posts) return details;
  // بوستات فيها أكتر من رقم مختلف (خصم متدرّج مثلاً) مقصودة، فمنلمسهاش
  const used = new Set(details.campaign.posts.flatMap((p) => `${p.headline} ${p.subline} ${p.cta}`.match(PERCENT) ?? []));
  if (used.size !== 1) return details;
  const fix = (text: string) => text?.replace(PERCENT, official[0]);
  return {
    ...details,
    campaign: {
      ...details.campaign,
      posts: details.campaign.posts.map((p) => ({ ...p, headline: fix(p.headline), subline: fix(p.subline), cta: fix(p.cta) })),
    },
  };
}
