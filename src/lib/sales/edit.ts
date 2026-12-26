import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sheetData } from "./index";
import { callSheet } from "./sheet";
import { cairoDay, packInfo, type PersonEdit, type SheetData } from "./shared";

const MONEY = ["a", "w", "on", "end", "pack", "status"] as const;
const FAILED: Record<string, string> = {
  gone: "بيانات العميل ده اتغيرت في الشيت من شوية. قريتها تاني، راجعها وعدّل.",
  key: "المفتاح السري بتاع الشيت غلط",
};

export type EditResult = { error: string; stale?: boolean } | { sheet: SheetData; income: string };

/** الشيت الأول، وبعده بيعات التطبيق بتمشي معاه. نفس الطلب مرتين بيكتب مرة واحدة */
export async function editPerson(p: PersonEdit, userId: string): Promise<EditResult> {
  const sales = p.email ? await prisma.canvaSale.findMany({ where: { email: p.email }, include: { payments: true }, orderBy: { createdAt: "desc" } }) : [];
  const fresh = Date.now() - 2 * 60_000;
  if (sales.some((s) => ["todo", "running"].includes(s.sheetStep) && s.updatedAt.getTime() > fresh)) return { error: "آخر بيعة للعميل ده لسه بتتسجل. جرّب بعد ثواني." };

  const linked = p.subs.map((row) => {
    const same = sales.filter((s) => s.pack === row.was.pack);
    if (MONEY.some((k) => row.set[k] !== undefined) && same.some((s) => s.status === "PENDING")) return "open";
    const match = same.filter((s) => s.status === "PAID" && s.amount === row.was.a && cairoDay(s.early ? s.createdAt : s.paidAt ?? s.createdAt) === row.was.on);
    const sale = match.length === 1 ? match[0] : null;
    return sale && sale.payments.length > 1 && (row.set.a !== undefined || row.set.w !== undefined) ? "parts" : sale;
  });
  if (linked.includes("open")) return { error: "البيعة دي لسه عليها فلوس. عدّل الدفع من «المبيعات»." };
  if (linked.includes("parts")) return { error: "البيعة دي اتدفعت على أجزاء، فمبلغها مبيتعدلش من هنا." };

  const at = new Date();
  const moved = p.contact.email && p.email && p.contact.email !== p.email;
  const out = await callSheet({
    action: "person",
    id: p.id,
    clients: p.clients,
    subs: p.subs.map(({ r, k, set, income }) => ({ r, k, set, income })),
    add: p.add,
    mail: moved ? { from: p.email, to: p.contact.email } : null,
  }, 50_000);
  const sheet = sheetData(out, at);
  if (!sheet) {
    if (out?.error && FAILED[out.error]) return { error: FAILED[out.error], stale: out.error === "gone" };
    if ((out?.error === "layout" || out?.error === "bad") && out.detail && out.detail !== "bad") return { error: out.detail.slice(0, 200) };
    return { error: "الشيت مردش. جرّب تاني، ومش هيتكتب مرتين." };
  }

  const { email, phone, user } = p.contact;
  await prisma.$transaction([
    ...(sales.length && (email || phone !== undefined || user !== undefined)
      ? [
          prisma.canvaSale.updateMany({ where: { id: { in: sales.map((s) => s.id) } }, data: { ...(email && { email }), ...(phone !== undefined && { phone: phone || null }), ...(user !== undefined && { whatsapp: user || null }) } }),
          // الرسالة اللي لسه موصلتش تتكتب من الأول للإيميل الجديد
          ...(moved ? [prisma.canvaSale.updateMany({ where: { id: { in: sales.map((s) => s.id) }, emailStep: { not: "done" } }, data: { emailContent: Prisma.DbNull } })] : []),
        ]
      : []),
    ...p.subs.flatMap(({ set }, i) => {
      const sale = linked[i];
      if (!sale || typeof sale === "string" || !MONEY.some((k) => set[k] !== undefined)) return [];
      const one = sale.payments.length === 1 ? sale.payments[0] : null;
      return [
        prisma.canvaSale.update({
          where: { id: sale.id },
          data: {
            ...(set.pack && packInfo(set.pack) && { pack: set.pack }),
            ...(set.a && { amount: set.a }),
            ...(set.w && { method: set.w }),
            ...(set.end !== undefined && { endsOn: set.end ? new Date(set.end) : null }),
            ...(set.on && !sale.early && { paidAt: new Date(`${set.on}T12:00:00Z`) }),
            ...(set.status === "ملغي" && { status: "CANCELLED" }),
          },
        }),
        ...(one && (set.a || set.w) ? [prisma.salePayment.update({ where: { id: one.id }, data: { ...(set.a && { amount: set.a }), ...(set.w && { method: set.w }) } })] : []),
      ];
    }),
    prisma.auditLog.create({ data: { userId, action: "sale.customer", target: email || p.email || null, details: p.summary } }),
  ]);
  return { sheet, income: out?.income ?? "" };
}
