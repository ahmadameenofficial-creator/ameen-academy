// حدود صفحة الإيميل — للصفحة وللسيرفر مع بعض
export const MAX_RECIPIENTS = 20;
export const DIRECT_CHUNK = 8; // كام رسالة في الطلب الواحد، عشان نفضل تحت دقيقة
export const PROTECTED_CHUNK = 3; // النسخة باسم كل واحد بتاخد وقت أطول
export const MAX_ITEMS = 6;
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_LABEL = "10 ميجا";
export const MAX_TOTAL_BYTES = 15 * 1024 * 1024;

export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** بيفصل الإيميلات المكتوبة بمسافة أو فاصلة أو سطر جديد */
export function splitEmails(text: string) {
  const parts = text.split(/[\s,;،؛]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const unique = [...new Set(parts)];
  const ok = (e: string) => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"'.]{2,}$/.test(e);
  return { valid: unique.filter(ok), invalid: unique.filter((e) => !ok(e)) };
}
