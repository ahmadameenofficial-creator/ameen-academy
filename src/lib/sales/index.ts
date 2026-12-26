import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { renderCampaignHtml, type CampaignContent } from "@/lib/campaign-email";
import { protectPdf } from "@/lib/pdf-protect";
import { loadBook } from "./book";
import { saleEmail } from "./email";
import { claimSales, enroll, findCourse } from "./claim";
import { callSheet, type SheetReply } from "./sheet";
import { addMonths, cairoClock, cairoDay, packInfo, type SaleRow, type SheetData, type Step, type StepState } from "./shared";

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
  now: number; // اللي دفعه دلوقتي
  due: string; // هيدفع الباقي امتى. فاضي = محددش
  early: boolean; // يبدأ قبل ما يكمّل
  start: string; // التجديد بيبدأ بعد ما القديم يخلص. فاضي = من يوم الدفع
  confirmed: boolean; // قال إنها بيعة تانية لنفس الإيميل
}

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** الاشتراك بيبدأ من النهارده بتوقيت القاهرة أو من آخر القديم، والهدايا بتتبعت. بيحصل مرة واحدة في البيعة */
function activate(s: { pack: string; wantBook: boolean; wantCourse: boolean; startsOn: Date | null }) {
  const today = cairoDay();
  const months = packInfo(s.pack)?.months ?? 0;
  const start = months && s.startsOn && day(s.startsOn)! > today ? day(s.startsOn)! : today;
  return {
    startsOn: new Date(start),
    endsOn: months ? new Date(addMonths(start, months)) : null,
    courseStep: s.wantCourse ? "todo" : "none",
    emailStep: s.wantBook || s.wantCourse ? "todo" : "none",
  };
}

const sum = (list: { amount: number }[]) => list.reduce((n, p) => n + p.amount, 0);
/** البيعات القديمة المدفوعة ملهاش صفوف دفعات */
const receivedOf = (s: { status: string; amount: number; payments: { amount: number }[] }) => (s.status === "PAID" && !s.payments.length ? s.amount : sum(s.payments));

/** بيعة مفتوحة لنفس العميل والباقة مهما كانت قديمة، أو أي بيعة ليهم في آخر 24 ساعة */
export async function sameSale(email: string, pack: string, exceptId: string) {
  const s = await prisma.canvaSale.findFirst({
    where: { email, pack, id: { not: exceptId }, OR: [{ status: "PENDING" }, { status: "PAID", createdAt: { gte: new Date(Date.now() - DAY) } }] },
    orderBy: [{ status: "desc" }, { createdAt: "desc" }],
    include: { payments: true },
  });
  return s && { pack: s.pack, amount: s.amount, left: s.amount - receivedOf(s) };
}

/** البيعة وسجل الحركات بيتحفظوا مع بعض. نفس الرقم مرتين = بيعة واحدة */
export async function createSale(input: SaleInput, userId: string) {
  const paid = input.now >= input.amount;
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
          status: paid ? "PAID" : "PENDING",
          paidAt: paid ? new Date() : null,
          dueOn: !paid && input.due ? new Date(input.due) : null,
          early: !paid && input.early,
          sheetStep: "todo",
          ...((paid || input.early) && activate(wants)),
          ...(input.now > 0 && { payments: { create: { id: input.id, amount: input.now, method: input.method } } }),
        },
      }),
      prisma.auditLog.create({ data: { userId, action: paid ? "sale.paid" : "sale.pending", target: input.id, details: `${input.pack} (${input.email})` } }),
    ]);
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
  }
}

export interface PaymentInput { payment: string; amount: number; method: string; due: string }
/** دفعة على بيعة مفتوحة. لو كمّلت المبلغ البيعة بتبقى مدفوعة. بيرجّع رسالة لو مينفعش */
export async function addPayment(id: string, p: PaymentInput, userId: string): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // دفعتين في نفس اللحظة ياخدوا دورهم
    await tx.$queryRaw`SELECT 1 FROM "CanvaSale" WHERE "id" = ${id} FOR UPDATE`;
    const sale = await tx.canvaSale.findUnique({ where: { id }, include: { payments: true } });
    if (!sale) return "مش لاقي البيعة دي";
    if (sale.payments.some((x) => x.id === p.payment)) return "";
    if (sale.status !== "PENDING") return "البيعة دي مقفولة، ومتسجلش عليها حاجة";
    const left = sale.amount - sum(sale.payments);
    if (p.amount > left) return `الباقي ${left / 100} جنيه بس`;
    const paid = p.amount === left;
    await tx.salePayment.create({ data: { id: p.payment, saleId: id, amount: p.amount, method: p.method } });
    await tx.canvaSale.update({
      where: { id },
      data: { sheetStep: "todo", dueOn: !paid && p.due ? new Date(p.due) : null, ...(paid && { status: "PAID", paidAt: new Date(), ...(!sale.early && activate(sale)) }) },
    });
    await tx.auditLog.create({ data: { userId, action: paid ? "sale.paid" : "sale.payment", target: id, details: `${sale.pack} (${sale.email})` } });
    return "";
  });
}

/** غيّر كلامه وهيدفع يوم تاني */
export async function setDue(id: string, due: string) {
  await prisma.canvaSale.updateMany({ where: { id, status: "PENDING" }, data: { dueOn: due ? new Date(due) : null, sheetStep: "todo" } });
}

/** إلغاء اللي لسه مكمّلش بس. اللي دفعه بيفضل في الدخل */
export async function cancelSale(id: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.canvaSale.updateMany({ where: { id, status: "PENDING" }, data: { status: "CANCELLED", dueOn: null, sheetStep: "todo" } });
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
    // الإيميل اتصلّح = رسالة جديدة
    { idempotencyKey: `sale/${id}/${sale.email}` },
  );
  // نفس المفتاح بمحتوى مختلف = الرسالة الأولى Resend استلمها فعلاً
  if (error && error.name !== "invalid_idempotent_request") {
    console.error("[sale] resend", error.name);
    if (/quota/.test(error.name)) throw new StepError("رصيد الإيميلات في Resend خلص. جرّب بكرة.");
    throw new StepError("الإيميل متبعتش. جرّب تاني.");
  }
  return { data: sale.wantBook ? { bookSentOn: new Date(cairoDay()) } : {} };
}

type Paid = { amount: number; method: string; at: Date };
/** اللي بيتكتب في «ملاحظات»: الاتفاق والباقي، أو كل جزء وصل امتى */
function noteOf(s: { notes: string | null; status: string; amount: number; dueOn: Date | null; payments: Paid[] }) {
  const got = sum(s.payments) / 100;
  const total = s.amount / 100;
  let auto = "";
  if (s.status === "PENDING") auto = [`متفق على ${total}`, got > 0 && `دفع ${got}، باقي ${(s.amount - sum(s.payments)) / 100}`, s.dueOn && `هيدفع يوم ${day(s.dueOn)}`].filter(Boolean).join("، ");
  else if (s.status === "CANCELLED" && got > 0) auto = `دفع ${got} من ${total}`;
  else if (s.payments.length > 1) auto = `دفع ${s.payments.map((p) => `${p.amount / 100} يوم ${cairoDay(p.at)}`).join(" و")}`;
  return [s.notes, auto].filter(Boolean).join(" — ");
}

async function writeSheet(id: string) {
  const sale = await prisma.canvaSale.findUniqueOrThrow({ where: { id }, include: { payments: { orderBy: { at: "asc" } } } });
  const when = sale.early ? sale.createdAt : sale.paidAt ?? sale.createdAt;
  const old = sale.status === "PAID" && !sale.payments.length;
  const out = await callSheet({
    action: "sale",
    id,
    status: sale.status === "PAID" ? "paid" : sale.status === "CANCELLED" ? "cancelled" : "pending",
    months: packInfo(sale.pack)?.months ?? 0,
    start: day(sale.startsOn),
    force: sale.sheetForce,
    adopt: !sale.sheetForce, // لو كاتبه بإيده «مستني دفع» بنكمّل على نفس الصف
    early: sale.early,
    ...(!old && { pays: sale.payments.map((p) => ({ id: p.id, d: cairoDay(p.at), h: cairoClock(p.at), a: p.amount, w: p.method })) }),
    client: true,
    book: day(sale.bookSentOn),
    item: { t: "in", d: cairoDay(when), h: cairoClock(when), a: sale.amount, c: "", w: sale.payments.at(-1)?.method ?? sale.method, n: "" },
    sale: { email: sale.email, user: sale.whatsapp ?? "", phone: sale.phone ?? "", pack: sale.pack, note: noteOf(sale) },
  });
  if (out?.ok) return;
  if (out?.error === "dup") throw new StepError(DUP_IN_SHEET);
  if (out?.error === "key") throw new StepError("المفتاح السري بتاع الشيت غلط");
  if ((out?.error === "layout" || out?.error === "bad") && out.detail) throw new StepError(out.detail.slice(0, 200));
  throw new StepError("الشيت مردش. جرّب تاني.");
}
/** قراية بس من شيت الاشتراكات */
export async function readSubs() {
  const at = new Date();
  return sheetData(await callSheet({ action: "subs" }, 50_000), at);
}
export const sheetData = (out: SheetReply | null, at: Date): SheetData | null =>
  out?.ok && out.subs ? { subs: out.subs, loose: out.loose ?? [], clients: out.clients ?? null, test: out.mode === "test", at: at.toISOString() } : null;
export const DUP_IN_SHEET = "نفس الإيميل متسجل في الشيت من يوم أو أقل";

export async function listSales(): Promise<SaleRow[]> {
  const query = { orderBy: { createdAt: "desc" }, omit: { emailContent: true }, include: { payments: { select: { amount: true } } } } as const;
  // اللي عليه فلوس بيفضل ظاهر مهما كان قديم
  const [open, recent] = await Promise.all([prisma.canvaSale.findMany({ ...query, where: { status: "PENDING" } }), prisma.canvaSale.findMany({ ...query, take: 50 })]);
  const rows = [...recent, ...open.filter((s) => !recent.some((r) => r.id === s.id))];
  const old = Date.now() - STALE_MS;
  return rows.map((s) => {
    const one = (state: string, error: string | null) =>
      (state === "todo" || state === "running") && s.updatedAt.getTime() < old ? { state: "failed" as const, error: "وقفت في النص. جرّب تاني." } : { state: state as StepState, error };
    return {
      id: s.id, email: s.email, phone: s.phone, whatsapp: s.whatsapp, pack: s.pack, amount: s.amount, method: s.method,
      wantBook: s.wantBook, wantCourse: s.wantCourse, paid: s.status === "PAID", received: receivedOf(s), dueOn: day(s.dueOn), early: s.early, cancelled: s.status === "CANCELLED", createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(), parts: s.payments.length, endsOn: day(s.endsOn),
      steps: { course: one(s.courseStep, s.courseError), email: one(s.emailStep, s.emailError), sheet: one(s.sheetStep, s.sheetError) },
    };
  });
}
