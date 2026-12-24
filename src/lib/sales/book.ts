import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { prisma } from "@/lib/prisma";

const NAME = "canva-book";
export const PART_BYTES = 3 * 1024 * 1024; // Vercel بيرفض أي طلب أكبر من 4.5 ميجا
export const MAX_PARTS = 8;

let cached: { version: string; bytes: Uint8Array } | null = null;

export async function bookReady() {
  return (await prisma.privateFile.count({ where: { name: NAME, ready: true } })) > 0;
}

export async function loadBook(): Promise<Uint8Array | null> {
  const head = await prisma.privateFile.findFirst({ where: { name: NAME, ready: true }, orderBy: { createdAt: "desc" }, select: { version: true } });
  if (!head) return null;
  if (cached?.version === head.version) return cached.bytes;
  const parts = await prisma.privateFile.findMany({ where: { version: head.version }, orderBy: { part: "asc" }, select: { bytes: true } });
  cached = { version: head.version, bytes: new Uint8Array(Buffer.concat(parts.map((p) => p.bytes))) };
  return cached.bytes;
}

export async function savePart(version: string | null, part: number, bytes: Uint8Array) {
  const v = version ?? randomUUID();
  const data = { name: NAME, bytes: Buffer.from(bytes), ready: false };
  await prisma.privateFile.upsert({ where: { version_part: { version: v, part } }, create: { version: v, part, ...data }, update: data });
  return v;
}

/** النسخة الجديدة بتشتغل بعد ما نتأكد إنها PDF سليم، والقديمة بتتشال وقتها */
export async function finishBook(version: string, parts: number) {
  const rows = await prisma.privateFile.findMany({ where: { version, name: NAME }, orderBy: { part: "asc" }, select: { part: true, bytes: true } });
  if (rows.length !== parts || rows.some((r, i) => r.part !== i)) return null;
  const pages = await PDFDocument.load(Buffer.concat(rows.map((r) => r.bytes)), { updateMetadata: false }).then((d) => d.getPageCount(), () => 0);
  if (!pages) {
    await prisma.privateFile.deleteMany({ where: { version } });
    return null;
  }
  await prisma.$transaction([
    prisma.privateFile.updateMany({ where: { version }, data: { ready: true } }),
    prisma.privateFile.deleteMany({ where: { name: NAME, version: { not: version } } }),
  ]);
  return pages;
}
