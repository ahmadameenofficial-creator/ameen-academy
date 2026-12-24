import { NextResponse } from "next/server";
import { requireOwnerApi, unauthorized, badRequest } from "@/lib/admin-api";
import { finishBook, MAX_PARTS, PART_BYTES, savePart } from "@/lib/sales/book";

export const maxDuration = 60;

/** رفع الكتاب على أجزاء. مفيش أي رابط بيرجّعه تاني، بيتقري من السيرفر وقت الإرسال بس */
export async function PUT(req: Request) {
  if (!(await requireOwnerApi())) return unauthorized();
  const q = new URL(req.url).searchParams;
  const part = Number(q.get("part"));
  const parts = Number(q.get("parts"));
  const version = q.get("version");
  if (!Number.isInteger(part) || !Number.isInteger(parts) || part < 0 || part >= parts || parts > MAX_PARTS || (part > 0 && !version)) return badRequest("الملف كبير. أقصى حجم 24 ميجا.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length || bytes.length > PART_BYTES) return badRequest("الجزء ده مترفعش. جرّب تاني.");
  const v = await savePart(version, part, bytes);
  if (part < parts - 1) return NextResponse.json({ version: v });
  const pages = await finishBook(v, parts);
  return pages ? NextResponse.json({ pages }) : badRequest("الملف ده مش PDF سليم");
}
