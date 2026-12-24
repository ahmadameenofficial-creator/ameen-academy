import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, degrees, rgb } from "pdf-lib";
import { drawShapedText, measureShapedText } from "@/lib/arabic-text";

const RIGHTS = "حقوق النشر محفوظة لأحمد أمين. ممنوع النشر أو البيع";
const GRAY = rgb(0.5, 0.47, 0.54); // باين على الصفحة البيضا والغلاف الأسود

/**
 * بيكتب إيميل صاحب النسخة على كل صفحة: سطر تحت، وعلامة مايلة خفيفة في النص.
 * مش قفل: اللي عايز ينسخ هيقدر، بس النسخة المسربة بتقول جت من مين.
 */
export async function protectPdf(bytes: Uint8Array, email: string) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const font = (fontkit as any).create(await readFile(join(process.cwd(), "public/fonts/IBMPlexSansArabic-Regular.ttf")));
  const fit = (text: string, size: number, max: number) => Math.min(size, (size * max) / measureShapedText(font, text, size));

  // العلامة بتتعمل مرة واحدة وتتكرر على الصفحات، فحجم الملف مبيزيدش
  const stampDoc = await PDFDocument.create({ updateMetadata: false });
  const foot = stampDoc.addPage([400, 12]);
  const mailSize = fit(email, 7, 190);
  drawShapedText(foot, font, email, { x: 0, y: 3, size: mailSize, color: GRAY });
  drawShapedText(foot, font, RIGHTS, { x: 400 - measureShapedText(font, RIGHTS, 7), y: 3, size: 7, color: GRAY });
  const mark = stampDoc.addPage([400, 40]);
  const markSize = fit(email, 28, 390);
  drawShapedText(mark, font, email, { x: (400 - measureShapedText(font, email, markSize)) / 2, y: 12, size: markSize, color: GRAY });
  const [footer, watermark] = await doc.embedPdf(stampDoc, [0, 1]);

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const w = width * 0.86;
    page.drawPage(footer, { x: (width - w) / 2, y: height * 0.008, width: w, height: (w * 12) / 400 });
    // 35 درجة حوالين نص الصفحة
    const m = width * 0.95;
    const a = (35 * Math.PI) / 180;
    const h = (m * 40) / 400;
    page.drawPage(watermark, {
      x: width / 2 - (m / 2) * Math.cos(a) + (h / 2) * Math.sin(a),
      y: height / 2 - (m / 2) * Math.sin(a) - (h / 2) * Math.cos(a),
      width: m,
      height: h,
      rotate: degrees(35),
      opacity: 0.12,
    });
  }
  doc.setSubject(`نسخة خاصة: ${email}`);
  return Buffer.from(await doc.save());
}
