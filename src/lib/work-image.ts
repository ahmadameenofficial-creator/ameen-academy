/**
 * صور الأعمال المرفوعة على Vercel Blob بتتصغّر على قد الشاشة.
 * أي مصدر تاني بيتعرض زي ما هو، عشان next/image بيرفض المصادر غير المسجلة في next.config.
 */
export function canResizeImage(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** الملف ده اترفع من حساب الشخص ده؟ كل حساب صوره في فولدر باسمه (شوف api/upload) */
export function isUploadOf(url: string, userId: string): boolean {
  return canResizeImage(url) && new URL(url).pathname.startsWith(`/uploads/${userId}/`);
}
