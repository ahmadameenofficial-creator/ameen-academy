import { z } from "zod";

export const REVIEW_MAX = 600;

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  // الكلام اختياري: اللي مش عايز رأيه يظهر في الموقع بيبعت النجوم بس
  comment: z.string().trim().max(REVIEW_MAX).transform((v) => v || null),
});

/** في الموقع بيظهر الاسم الأول بس */
export const firstName = (name: string | null | undefined) => {
  const [first, second] = (name ?? "").trim().split(/\s+/);
  if (!first) return "طالب";
  // "عبد الرحمن" و"أبو بكر" اسم واحد من كلمتين
  return second && ["عبد", "أبو", "ابو"].includes(first) ? `${first} ${second}` : first;
};
