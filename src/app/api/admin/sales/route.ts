import { after, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerApi, unauthorized, badRequest } from "@/lib/admin-api";
import { cancelSale, createSale, listSales, markPaid, readSubs, recentSale, retryStep, runSale } from "@/lib/sales";
import { bookReady } from "@/lib/sales/book";
import { ifReady, setupSales } from "@/lib/sales/setup";
import { METHODS, packInfo } from "@/lib/sales/shared";

export const maxDuration = 60;

const short = z.string().trim().max(80);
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
    amount: z.number().int().positive().max(100_000_00),
    method: z.enum(METHODS),
    book: z.boolean(),
    course: z.boolean(),
    paid: z.boolean(),
    start: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).refine((v) => !v || (!isNaN(Date.parse(v)) && Date.parse(v) < Date.now() + 800 * 864e5)),
    confirmed: z.boolean(),
  }),
  z.object({ action: z.literal("cancel"), id: z.string().uuid() }),
  z.object({ action: z.literal("pay"), id: z.string().uuid() }),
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
    if (input.action === "setup") await setupSales();
    else {
      if (input.action === "create") {
        const recent = input.confirmed ? null : await recentSale(input.email, input.pack, input.id);
        if (recent) return NextResponse.json({ recent: { pack: recent.pack, amount: recent.amount, paid: recent.status === "PAID" } }, { status: 409 });
        await createSale(input, session.user.id);
      } else if (input.action === "pay") await markPaid(input.id, session.user.id);
      else if (input.action === "cancel") await cancelSale(input.id, session.user.id);
      else await retryStep(input.id, input.step, input.force);
      // البيعة اتحفظت. الباقي بيكمّل على السيرفر حتى لو التطبيق اتقفل
      after(() => runSale(input.id).catch((e) => console.error("[sale] run", e instanceof Error ? e.message : "unknown")));
    }
    return NextResponse.json((await state()) ?? { setup: true });
  } catch (error) {
    console.error("[sale]", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "البيعة متحفظتش. جرّب تاني." }, { status: 500 });
  }
}
