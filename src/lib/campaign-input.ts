import { createHash } from "node:crypto";
import { z } from "zod";
import { EMAIL_HEROES, EMAIL_DESIGNS } from "@/lib/campaign-email";
import { MAX_FILES, MAX_ITEMS, MAX_TOTAL_BYTES, MAX_RECIPIENTS } from "@/lib/campaign-limits";

const httpsUrl = z.string().trim().url().startsWith("https://").max(1000);

/** ملفات اترفعت من صفحة الإيميل بس، مش أي رابط من بره */
export function isOwnFile(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.startsWith("/email/") && !u.search;
  } catch {
    return false;
  }
}

export const contentSchema = z
  .object({
    subject: z.string().trim().min(3).max(150),
    preview: z.string().trim().max(200),
    body: z.string().trim().min(5).max(8000),
    buttonText: z.string().trim().max(60),
    buttonUrl: z.union([z.literal(""), httpsUrl]),
    design: z.enum(EMAIL_DESIGNS).default("classic"),
    hero: z.string().refine((u) => !u || EMAIL_HEROES.some((h) => h.url === u) || isOwnFile(u)).default(""),
    items: z
      .array(z.object({ title: z.string().trim().min(1).max(200), text: z.string().trim().max(400), url: httpsUrl, image: z.union([z.literal(""), httpsUrl]) }))
      .max(MAX_ITEMS)
      .default([]),
    files: z
      .array(z.object({ name: z.string().trim().min(1).max(150), url: z.string().refine(isOwnFile), size: z.number().int().positive() }))
      .max(MAX_FILES)
      .default([]),
    protect: z.boolean().default(false),
  })
  .refine((c) => Boolean(c.buttonText) === Boolean(c.buttonUrl), { message: "button" })
  .refine((c) => c.files.reduce((sum, f) => sum + f.size, 0) <= MAX_TOTAL_BYTES, { message: "files" });

export type CampaignInput = z.infer<typeof contentSchema>;

export const recipientsSchema = z
  .array(z.string().trim().toLowerCase().email())
  .min(1)
  .transform((list) => [...new Set(list)])
  .refine((list) => list.length <= MAX_RECIPIENTS);

/** اسم ثابت للرسالة، عشان نفس الكلام ميتبعتش للكل مرتين حتى لو شكله اتغيّر */
export function campaignName(c: CampaignInput) {
  const parts: unknown[] = [c.subject, c.preview, c.body, c.buttonText, c.buttonUrl];
  if (c.items.length || c.files.length) parts.push(c.items.map((i) => i.url), c.files.map((f) => f.url));
  return "site-" + createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
}
