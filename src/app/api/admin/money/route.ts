import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerApi, unauthorized, badRequest } from "@/lib/admin-api";
import { callSheet } from "@/lib/sales/sheet";

export const maxDuration = 60;

// التفاصيل بيراجعها السكربت نفسه قبل ما يكتب
const schema = z.object({ action: z.enum(["load", "prefs", "add", "sale", "edit", "remove", "move", "pay", "due", "renew"]) }).passthrough();

/** تطبيق «مصاريفي» بيكلم الشيت من هنا بحساب أحمد، من غير مفتاح على الموبايل */
export async function POST(req: Request) {
  if (!(await requireOwnerApi())) return unauthorized();
  const text = await req.text();
  if (text.length > 10_000) return badRequest("البيانات كبيرة");
  let raw: unknown = null;
  try { raw = JSON.parse(text); } catch { /* هيترفض تحت */ }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return badRequest("طلب مش مفهوم");
  const out = await callSheet(parsed.data, 50_000);
  return NextResponse.json(out ?? { ok: false, error: "retry" }, { headers: { "Cache-Control": "no-store" } });
}
