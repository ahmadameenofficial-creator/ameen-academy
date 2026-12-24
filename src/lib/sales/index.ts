import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { renderCampaignHtml, type CampaignContent } from "@/lib/campaign-email";
import { protectPdf } from "@/lib/pdf-protect";
import { loadBook } from "./book";
import { saleEmail } from "./email";
import { claimSales, enroll, findCourse } from "./claim";
import { callSheet } from "./sheet";
import { addMonths, cairoClock, cairoDay, packInfo, type SaleRow, type Step, type StepState } from "./shared";

const FROM = process.env.EMAIL_FROM || "Ameen Academy <noreply@ameen.academy>";
const STALE_MS = 2 * 60_000; // السيرفر بيقف بعد دقيقة، فاللي عدّى دقيقتين وقف في النص
const DAY = 24 * 60 * 60_000;

/** رسالة تتعرض لأحمد زي ما هي */
class StepError extends Error {}

export interface SaleInput {
  id: string;
  email: string;
  phone: string;
  whatsapp: string;
  pack: string;
  amount: number;
  method: string;
  notes: string;
  book: boolean;
  course: boolean;
  paid: boolean;
  start: string; // التجديد بيبدأ بعد ما القديم يخلص. فاضي = من يوم الدفع
  confirmed: boolean; // قال إنها بيعة تانية لنفس الإيميل
}

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** اللي بيتغير لحظة الدفع: الاشتراك بيبدأ من النهارده بتوقيت القاهرة، أو من آخر القديم */
function paidData(s: { pack: string; wantBook: boolean; wantCourse: boolean; startsOn: Date | null }) {
  const today = cairoDay();
  const months = packInfo(s.pack)?.months ?? 0;
  const start = months && s.startsOn && day(s.startsOn)! > today ? day(s.startsOn)! : today;
  return {
    status: "PAID",
    paidAt: new Date(),
    startsOn: new Date(start),
    endsOn: months ? new Date(addMonths(start, months)) : null,
    courseStep: s.wantCourse ? "todo" : "none",
    emailStep: s.wantBook || s.wantCourse ? "todo" : "none",
    sheetStep: "todo",
  };
}

export async function recentSale(email: string, pack: string, exceptId: string) {
  return prisma.canvaSale.findFirst({ where: { email, pack, status: { not: "CANCELLED" }, id: { not: exceptId }, createdAt: { gte: new Date(Date.now() - DAY) } }, orderBy: { createdAt: "desc" } });
}

/** البيعة وسجل الحركات بيتحفظوا مع بعض. نفس الرقم مرتين = بيعة واحدة */
export async function createSale(input: SaleInput, userId: string) {
  const wants = { pack: input.pack, wantBook: input.book, wantCourse: input.course, startsOn: input.start ? new Date(input.start) : null };
  try {
    await prisma.$transaction([
      prisma.canvaSale.create({
        data: {
          id: input.id,
          email: input.email,
          phone: input.phone || null,
          whatsapp: input.whatsapp || null,
          amount: input.amount,
          method: input.method,
          notes: input.notes || null,
          createdBy: userId,
          sheetForce: input.confirmed,
          ...wants,
          ...(input.paid ? paidData(wants) : { status: "PENDING", sheetStep: "todo" }),
        },
      }),
      prisma.auditLog.create({ data: { userId, action: input.paid ? "sale.paid" : "sale.pending", target: input.id, details: `${input.pack} (${input.email})` } }),
    ]);
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
  }
}

export async function markPaid(id: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    const sale = await tx.canvaSale.findUnique({ where: { id } });
    if (!sale) return;
    const { count } = await tx.canvaSale.updateMany({ where: { id, status: "PENDING" }, data: paidData(sale) });
    if (count) await tx.auditLog.create({ data: { userId, action: "sale.paid", target: id, details: `${sale.pack} (${sale.email})` } });
  });
}

/** إلغاء اللي لسه مدفعش بس. البيعة المدفوعة ليها فلوس وإيميل، فمبتتلغيش من هنا */
export async function cancelSale(id: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.canvaSale.updateMany({ where: { id, status: "PENDING" }, data: { status: "CANCELLED", sheetStep: "todo" } });
    if (count) await tx.auditLog.create({ data: { userId, action: "sale.cancelled", target: id } });
  });
}

/** بيرجّع الخطوة للطابور لو فشلت، أو لو وقفت في النص */
export async function retryStep(id: string, step: Step, force: boolean) {
  const old = new Date(Date.now() - STALE_MS);
  const { count } = await prisma.canvaSale.updateMany({
    where: { id, OR: [{ [`${step}Step`]: "failed" }, { [`${step}Step`]: { in: ["todo", "running"] }, updatedAt: { lt: old } }] },
    data: { [`${step}Step`]: "todo", ...(step === "sheet" && force && { sheetForce: true }) },
  });
  return count > 0;
}

/** بيحجز الخطوة لطلب واحد بس، حتى لو الزرار اتداس مرتين أو من جهازين */
async function step(id: string, name: Step, work: () => Promise<{ state?: StepState; data?: object } | void>) {
  const at = new Date();
  const claimed = await prisma.canvaSale.updateMany({ where: { id, [`${name}Step`]: "todo" }, data: { [`${name}Step`]: "running", [`${name}At`]: at, [`${name}Error`]: null } });
  if (!claimed.count) return false;
  const finish = (state: StepState, data: object) => prisma.canvaSale.updateMany({ where: { id, [`${name}Step`]: "running", [`${name}At`]: at }, data: { [`${name}Step`]: state, ...data } });
  try {
    const result = await work();
    await finish(result?.state ?? "done", result?.data ?? {});
    return true;
  } catch (error) {
    if (!(error instanceof StepError)) console.error(`[sale] ${name}`, error instanceof Error ? error.message : "unknown");
    await finish("failed", { [`${name}Error`]: error instanceof StepError ? error.message : "حصلت مشكلة. جرّب تاني." });
    return false;
  }
}

const findUser = (email: string) => prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });

/** الكورس ثم الإيميل ثم الشيت. كل خطوة لوحدها، فاللي يقع مبيوقفش الباقي */
export async function runSale(id: string) {
  const sale = await prisma.canvaSale.findUnique({ where: { id } });
  if (!sale) return;

  await step(id, "course", async () => {
    const course = await findCourse();
    if (!course) throw new StepError("مش لاقي الكورس المجاني في الموقع");
    const user = await findUser(sale.email);
    if (!user) return { state: "waiting" as const };
    await enroll(user.id, course.id);
  });
  // لو عمل حساب في نفس اللحظة
  const late = await findUser(sale.email);
  if (late) await claimSales(late.id, sale.email);

  const emailed = await step(id, "email", () => sendSaleEmail(id));
  // الكتاب وصل بعد ما الشيت كان خلص، فعمود «اتبعتله الكتاب» محتاج يتحدّث
  if (emailed && sale.wantBook) await prisma.canvaSale.updateMany({ where: { id, sheetStep: "done" }, data: { sheetStep: "todo" } });

  await step(id, "sheet", () => writeSheet(id));
}

async function sendSaleEmail(id: string) {
  if (!process.env.RESEND_API_KEY) throw new StepError("مفتاح Resend مش متضاف على Vercel");
  const sale = await prisma.canvaSale.findUniqueOrThrow({ where: { id } });
  const book = sale.wantBook ? await loadBook() : null;
  if (sale.wantBook && !book) throw new StepError("ارفع ملف الكتاب الأول");

  let content = sale.emailContent as unknown as CampaignContent | null;
  if (!content) {
    const course = sale.wantCourse ? await findCourse() : null;
    if (sale.wantCourse && !course) throw new StepError("مش لاقي الكورس المجاني في الموقع");
    content = saleEmail({ email: sale.email, book: sale.wantBook, course, hasAccount: !!(await findUser(sale.email)) });
    await prisma.canvaSale.update({ where: { id }, data: { emailContent: content as object } });
  }
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(
    {
      from: FROM,
      to: sale.email,
      subject: content.subject,
      // رسالة شراء، فبتوصل حتى لو لاغي اشتراكه في رسايل التسويق
      html: renderCampaignHtml(content, null),
      attachments: book ? [{ filename: "صمم-كالمحترفين.pdf", content: (await protectPdf(book, sale.email)).toString("base64") }] : undefined,
    },
    { idempotencyKey: `sale/${id}` },
  );
  // نفس المفتاح بمحتوى مختلف = الرسالة الأولى Resend استلمها فعلاً
  if (error && error.name !== "invalid_idempotent_request") {
    console.error("[sale] resend", error.name);
    if (/quota/.test(error.name)) throw new StepError("رصيد الإيميلات في Resend خلص. جرّب بكرة.");
    throw new StepError("الإيميل متبعتش. جرّب تاني.");
  }
  return { data: sale.wantBook ? { bookSentOn: new Date(cairoDay()) } : {} };
}

async function writeSheet(id: string) {
  const sale = await prisma.canvaSale.findUniqueOrThrow({ where: { id } });
  const when = sale.paidAt ?? sale.createdAt;
  const out = await callSheet({
    action: "sale",
    id,
    status: sale.status === "PAID" ? "paid" : sale.status === "CANCELLED" ? "cancelled" : "pending",
    months: packInfo(sale.pack)?.months ?? 0,
    start: day(sale.startsOn),
    force: sale.sheetForce,
    client: true,
    book: day(sale.bookSentOn),
    item: { t: "in", d: cairoDay(when), h: cairoClock(when), a: sale.amount, c: "", w: sale.method, n: "" },
    sale: { email: sale.email, user: sale.whatsapp ?? "", phone: sale.phone ?? "", pack: sale.pack, note: sale.notes ?? "" },
  });
  if (out?.ok) return;
  if (out?.error === "dup") throw new StepError(DUP_IN_SHEET);
  if (out?.error === "key") throw new StepError("المفتاح السري بتاع الشيت غلط");
  if ((out?.error === "layout" || out?.error === "bad") && out.detail) throw new StepError(out.detail.slice(0, 200));
  throw new StepError("الشيت مردش. جرّب تاني.");
}
/** قراية بس من شيت الاشتراكات */
export async function readSubs() {
  const out = await callSheet({ action: "subs" }, 50_000);
  return out?.ok && out.subs ? { subs: out.subs, test: out.mode === "test" } : null;
}
export const DUP_IN_SHEET = "نفس الإيميل متسجل في الشيت من يوم أو أقل";

export async function listSales(): Promise<SaleRow[]> {
  const rows = await prisma.canvaSale.findMany({ orderBy: { createdAt: "desc" }, take: 50, omit: { emailContent: true } });
  const old = Date.now() - STALE_MS;
  return rows.map((s) => {
    const one = (state: string, error: string | null) =>
      (state === "todo" || state === "running") && s.updatedAt.getTime() < old ? { state: "failed" as const, error: "وقفت في النص. جرّب تاني." } : { state: state as StepState, error };
    return {
      id: s.id, email: s.email, phone: s.phone, whatsapp: s.whatsapp, pack: s.pack, amount: s.amount, method: s.method,
      wantBook: s.wantBook, wantCourse: s.wantCourse, paid: s.status === "PAID", cancelled: s.status === "CANCELLED", createdAt: s.createdAt.toISOString(), endsOn: day(s.endsOn),
      steps: { course: one(s.courseStep, s.courseError), email: one(s.emailStep, s.emailError), sheet: one(s.sheetStep, s.sheetError) },
    };
  });
}
