import { after, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerApi, unauthorized, badRequest } from "@/lib/admin-api";
import { addPayment, cancelSale, createSale, listSales, readSubs, retryStep, runSale, sameSale, setDue } from "@/lib/sales";
import { bookReady } from "@/lib/sales/book";
import { editPerson } from "@/lib/sales/edit";
import { ifReady, setupSales } from "@/lib/sales/setup";
import { METHODS, packInfo } from "@/lib/sales/shared";

export const maxDuration = 60;

const short = z.string().trim().max(80);
const money = z.number().int().max(100_000_00);
const dayOrNone = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).refine((v) => !v || (!isNaN(Date.parse(v)) && Date.parse(v) < Date.now() + 800 * 864e5));
const text = z.string().trim().max(300);
const mail = z.string().trim().toLowerCase().email().max(200);
const row = { r: z.number().int().min(2), k: z.string().max(60) };
const client = z.object({ name: text, phone: short, user: short, email: mail, status: short, note: text }).partial().strict();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setup") }),
  z.object({
    action: z.literal("create"),
    id: z.string().uuid(),
    email: z.string().trim().toLowerCase().email().max(200),
    phone: short,
    whatsapp: short,
    notes: z.string().trim().max(300),
    pack: z.string().trim().max(60).refine((v) => !!packInfo(v)),
    amount: money.positive(),
    method: z.enum(METHODS),
    book: z.boolean(),
    course: z.boolean(),
    now: money.min(0),
    due: dayOrNone,
    early: z.boolean(),
    start: dayOrNone,
    confirmed: z.boolean(),
  }),
  z.object({
    action: z.literal("edit"),
    id: z.string().uuid(),
    email: z.string().trim().toLowerCase().max(200),
    contact: z.object({ email: mail, phone: short, user: short }).partial().strict(),
    clients: z.array(z.object({ ...row, set: client })).max(20),
    subs: z.array(z.object({
      ...row,
      set: z.object({ email: mail, phone: short, user: short, pack: z.string().trim().min(2).max(60), a: money.min(0), on: dayOrNone.refine(Boolean), end: dayOrNone, w: short, status: short.min(1), note: text }).partial().strict(),
      income: z.boolean(),
      was: z.object({ pack: z.string().max(100), a: z.number(), on: z.string().max(20) }),
    })).max(60),
    add: client.nullable(),
    summary: z.string().max(1000),
  }),
  z.object({ action: z.literal("cancel"), id: z.string().uuid() }),
  z.object({ action: z.literal("pay"), id: z.string().uuid(), payment: z.string().uuid(), amount: money.positive(), method: z.enum(METHODS), due: dayOrNone }),
  z.object({ action: z.literal("due"), id: z.string().uuid(), due: dayOrNone }),
  z.object({ action: z.literal("retry"), id: z.string().uuid(), step: z.enum(["course", "email", "sheet"]), force: z.boolean() }),
]);

const state = () => ifReady(async () => ({ sales: await listSales(), book: await bookReady() }));

export async function GET(req: Request) {
  if (!(await requireOwnerApi())) return unauthorized();
  if (new URL(req.url).searchParams.has("subs")) return NextResponse.json((await readSubs()) ?? { error: "مقدرتش أقرا شيت الاشتراكات" }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json((await state()) ?? { setup: true });
}

export async function POST(req: Request) {
  const session = await requireOwnerApi();
  if (!session) return unauthorized();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("راجع الإيميل والباقة والمبلغ وطريقة الدفع");
  const input = parsed.data;
  try {
    if (input.action === "edit") {
      const r = await editPerson(input, session.user.id);
      if ("error" in r) return NextResponse.json(r, { status: 409 });
      return NextResponse.json({ ...((await state()) ?? { setup: true }), sheet: r.sheet, income: r.income });
    }
    if (input.action === "setup") await setupSales();
    else {
      if (input.action === "create") {
        if (!input.phone && !input.whatsapp) return badRequest("اكتب رقم الموبايل أو يوزر واتساب");
        if (input.now > input.amount) return badRequest("اللي دفعه أكتر من السعر كله");
        const recent = input.confirmed ? null : await sameSale(input.email, input.pack, input.id);
        if (recent) return NextResponse.json({ recent }, { status: 409 });
        await createSale(input, session.user.id);
      } else if (input.action === "pay") {
        const no = await addPayment(input.id, input, session.user.id);
        if (no) return badRequest(no);
      } else if (input.action === "due") await setDue(input.id, input.due);
      else if (input.action === "cancel") await cancelSale(input.id, session.user.id);
      else await retryStep(input.id, input.step, input.force);
      // البيعة اتحفظت. الباقي بيكمّل على السيرفر حتى لو التطبيق اتقفل
      after(() => runSale(input.id).catch((e) => console.error("[sale] run", e instanceof Error ? e.message : "unknown")));
    }
    return NextResponse.json((await state()) ?? { setup: true });
  } catch (error) {
    console.error("[sale]", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: input.action === "edit" ? "حصلت مشكلة. جرّب تاني، ومش هيتكتب مرتين." : "البيعة متحفظتش. جرّب تاني." }, { status: 500 });
  }
}
