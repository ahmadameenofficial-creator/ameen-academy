import { SITE_CONFIG } from "@/lib/constants";

// المفتاح علني بطبيعته: نفس القيمة موجودة في public/ca471f1b66f6b6ec1de387a9db49c4a2.txt عشان Bing يتأكد إن الموقع بتاعنا
const KEY = "ca471f1b66f6b6ec1de387a9db49c4a2";

/** يبلّغ Bing (وChatGPT وCopilot بيعتمدوا عليه) إن الصفحات دي جديدة أو اتعدلت */
export async function pingIndexNow(paths: string[]) {
  if (process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV !== "production" || !paths.length) return;
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE_CONFIG.url).host, key: KEY, urlList: paths.map((p) => new URL(p, SITE_CONFIG.url).href) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.warn("[indexnow]", res.status);
  } catch {
    // مش حرج: جوجل وBing هيلاقوا الصفحة من الـ sitemap
  }
}
