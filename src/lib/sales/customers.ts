// حسابات العملاء والتجديدات والرسايل. من غير واجهة ولا سيرفر، عشان تتجرب لوحدها
import { BUNDLE, cairoDay, hasTerms, partsOf, type SaleRow, type SheetSub } from "./shared";

export interface Period { product: string; pack: string; amount: number; end: string }
export interface Customer { email: string; name: string; phone: string; user: string; periods: Period[] }
export interface Renewal extends Period { customer: Customer; days: number }

const DEAD = ["ملغي", "مستني دفع"];
/** كانفا بالكتاب ومن غيره اشتراك واحد */
export const family = (pack: string) => { const p = partsOf(pack).product; return p === BUNDLE || p.startsWith("كانفا") ? "كانفا" : p; };
export const daysTo = (day: string, today: string) => Math.round((Date.parse(day) - Date.parse(today)) / 864e5);

/** الشيت فيه كل القديم، وقاعدة البيانات فيها آخر البيعات حتى لو الشيت لسه موصلوش */
export function customers(subs: SheetSub[], sales: SaleRow[]): Map<string, Customer> {
  const all = new Map<string, Customer>();
  const put = (email: string, name: string, phone: string, user: string, period: Period | null) => {
    const c = all.get(email) ?? { email, name: "", phone: "", user: "", periods: [] };
    c.name = name || c.name;
    c.phone = phone || c.phone;
    c.user = user || c.user;
    if (period && !c.periods.some((p) => p.pack === period.pack && p.end === period.end)) c.periods.push(period);
    all.set(email, c);
  };
  for (const s of subs) put(s.email, s.name, s.phone, s.user, DEAD.includes(s.status) ? null : { product: family(s.pack), pack: s.pack, amount: s.a, end: s.end });
  for (const s of [...sales].reverse()) if (!s.cancelled) put(s.email, "", s.phone ?? "", s.whatsapp ?? "", s.paid || s.endsOn ? { product: family(s.pack), pack: s.pack, amount: s.amount, end: s.endsOn ?? "" } : null);
  return all;
}

/** آخر نهاية لكل خدمة عند العميل */
export function latest(c: Customer): Period[] {
  const out = new Map<string, Period>();
  for (const p of c.periods) if (p.end && p.end > (out.get(p.product)?.end ?? "")) out.set(p.product, p);
  return [...out.values()];
}

/** اللي بيخلص خلال أسبوعين، واللي خلص من شهر أو أقل ومجددش */
export function renewals(all: Map<string, Customer>, today: string): Renewal[] {
  return [...all.values()]
    .flatMap((customer) => latest(customer).map((p) => ({ ...p, customer, days: daysTo(p.end, today) })))
    .filter((r) => r.days >= -30 && r.days <= 14)
    .sort((a, b) => Number(a.days < 0) - Number(b.days < 0) || Math.abs(a.days) - Math.abs(b.days));
}

/** آخر أسعار اتباعت بيها الباقة فعلاً */
export function prices(pack: string, subs: SheetSub[], sales: SaleRow[]): number[] {
  // اللي لسه مكمّلش مكتوب في الشيت باللي دفعه بس، وده مش سعر
  const owing = new Set(sales.filter((s) => !s.paid).map((s) => s.email));
  const list = [...sales.filter((s) => s.pack === pack && !s.cancelled).map((s) => s.amount), ...subs.filter((s) => s.pack === pack && !DEAD.includes(s.status) && !owing.has(s.email)).map((s) => s.a).reverse()];
  return [...new Set(list.filter((v) => v > 0))].slice(0, 3);
}

export const left = (s: SaleRow) => (s.paid || s.cancelled ? 0 : s.amount - s.received);
/** اللي لسه عليهم فلوس: الأقرب ميعاد الأول، واللي محددش في الآخر */
export const owing = (sales: SaleRow[]) => sales.filter((s) => left(s) > 0).sort((a, b) => (a.dueOn ?? "9").localeCompare(b.dueOn ?? "9"));
/** ميعاده النهارده أو فات */
export const isDue = (s: SaleRow, today: string) => left(s) > 0 && !!s.dueOn && s.dueOn <= today;
export function dueText(dueOn: string | null, today: string) {
  if (!dueOn) return "محددش هيدفع امتى";
  const n = daysTo(dueOn, today);
  if (n < 0) return n === -1 ? "كان المفروض يدفع امبارح" : `كان المفروض يدفع يوم ${shortDay(dueOn)}`;
  return `المفروض يدفع ${n === 0 ? "النهارده" : n === 1 ? "بكرة" : `يوم ${shortDay(dueOn)}`}`;
}
/** اللي أحمد كتبه بإيده في الشيت «مستني دفع» ومتسجلش من التطبيق بعدها */
export const waitingInSheet = (subs: SheetSub[], sales: SaleRow[], email: string) =>
  subs.filter((s) => s.email === email && s.status === "مستني دفع" && !sales.some((x) => x.email === email && x.pack === s.pack && !x.cancelled && cairoDay(new Date(x.createdAt)) >= s.on)).at(-1);

export function match(all: Map<string, Customer>, text: string): Customer[] {
  const t = latin(text).trim().toLowerCase();
  if (t.length < 2) return [];
  const digits = t.replace(/\D/g, "").replace(/^0+/, "");
  return [...all.values()].filter((c) => c.email.includes(t) || c.name.toLowerCase().includes(t) || c.user.toLowerCase().includes(t) || (digits.length > 3 && digits.length >= t.length - 4 && c.phone.replace(/\D/g, "").includes(digits))).slice(0, 4);
}

export const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** بيطلّع الإيميل والموبايل من رسالة العميل زي ما هي */
export function readContact(text: string) {
  const s = latin(text);
  const email = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/i.exec(s)?.[0].toLowerCase() ?? "";
  const phone = /(?:\+|00)?\d(?:[\s-]?\d){9,13}/.exec(s.replace(/\S+@\S+/g, " "))?.[0].replace(/[\s-]/g, "") ?? "";
  return { email, phone };
}

const WRONG: Record<string, string[]> = {
  "gmail.com": ["gmail.con", "gmail.co", "gmail.cm", "gmail.om", "gmail.comm", "gmai.com", "gmial.com", "gmal.com", "gmil.com", "gamil.com", "gmaill.com", "gnail.com", "gmail.net"],
  "hotmail.com": ["hotmail.con", "hotmail.co", "hotmial.com", "hotmai.com"],
  "yahoo.com": ["yahoo.con", "yahoo.co", "yaho.com", "yhoo.com"],
  "icloud.com": ["icloud.con", "iclod.com", "icloud.co"],
};
/** الكتاب بيتبعت لوحده، فغلطة في الإيميل معناها مش هيوصل */
export function betterEmail(email: string) {
  const [name, domain = ""] = email.trim().toLowerCase().split("@");
  const right = Object.keys(WRONG).find((k) => WRONG[k].includes(domain));
  return right ? `${name}@${right}` : "";
}

/** من غير رقم، واتساب بيفتح ويختار هو المحادثة */
export function whatsapp(phone: string, text: string) {
  let d = latin(phone).replace(/\D/g, "").replace(/^00/, "");
  if (/^01\d{9}$/.test(d)) d = `2${d}`;
  else if (/^1\d{9}$/.test(d)) d = `20${d}`;
  return `https://wa.me/${d.length >= 11 && !d.startsWith("0") ? d : ""}?text=${encodeURIComponent(text)}`;
}

const dayText = (d: string) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(d));
const shortDay = (d: string) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d));
const pounds = (v: number) => (v / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
/** «اشتراك GPT لمدة 3 شهور» */
export function packText(pack: string) {
  const { product, term } = partsOf(pack);
  return hasTerms(product) && term && term !== "مرة واحدة" ? `اشتراك ${product} لمدة ${term}` : product;
}

export const renewText = (r: Renewal) =>
  `أهلاً بيك${r.customer.name ? ` يا ${r.customer.name}` : ""}، ${r.days < 0 ? `اشتراك ${r.product} بتاعك خلص يوم` : `اشتراك ${r.product} بتاعك هيخلص يوم`} ${dayText(r.end)}. تحب أجددهولك؟`;
export function saleText(s: SaleRow) {
  if (!s.paid && s.received) return `أهلاً بيك، وصلني منك ${pounds(s.received)} جنيه من ${pounds(s.amount)} (${packText(s.pack)}).\nالباقي ${pounds(left(s))} جنيه${s.dueOn ? `، ${s.dueOn < cairoDay() ? "كان ميعادنا" : "ميعادنا"} يوم ${shortDay(s.dueOn)}` : ""}. ابعتلي صورة التحويل لما تحوّل.`;
  if (!s.paid) return `أهلاً بيك، طلبك: ${packText(s.pack)}.\nالمبلغ ${pounds(s.amount)} جنيه على ${s.method}. ابعتلي صورة التحويل عشان أكمّل معاك.`;
  const gifts = s.steps.email.state === "done" ? [s.wantBook && "الكتاب", s.wantCourse && "الكورس"].filter(Boolean).join(" و") : "";
  return [`تمام، وصلني ${pounds(s.amount)} جنيه. شكراً ليك.`, s.endsOn ? `${packText(s.pack)}، لحد ${dayText(s.endsOn)}.` : `${packText(s.pack)}.`, gifts && `بعتلك ${gifts} على ${s.email}. لو ملقتش الرسالة بص في Spam.`].filter(Boolean).join("\n");
}
