import type { SheetClient, SheetSub } from "./shared";

export interface SheetReply { ok: boolean; error?: string; detail?: string; mode?: string; subs?: SheetSub[]; loose?: SheetSub[]; clients?: SheetClient[]; income?: "done" | "none" | "" }

/** بيكلم الشيت من السيرفر، فالمفتاح مبيوصلش لأي جهاز. null = مردش */
export async function callSheet(body: Record<string, unknown>, timeout = 25_000): Promise<SheetReply | null> {
  const url = process.env.SALES_SHEET_URL ?? "";
  const key = process.env.SALES_SHEET_KEY ?? "";
  if (!url || !key) return { ok: false, error: "layout", detail: "الشيت لسه مش مربوط بالموقع" };
  if (!/^(https:\/\/script\.google\.com|http:\/\/127\.0\.0\.1:\d+)\//.test(url)) return { ok: false, error: "layout", detail: "رابط الشيت غلط" };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({ ...body, key }),
  }).catch(() => null);
  return (await res?.json().catch(() => null)) ?? null;
}
