// حسابات العملاء والتجديدات والرسايل. من غير واجهة ولا سيرفر، عشان تتجرب لوحدها
import { BUNDLE, cairoDay, hasTerms, partsOf, type SaleRow, type SheetClient, type SheetData, type SheetSub } from "./shared";

export interface Period { product: string; pack: string; amount: number; end: string }
export interface Customer { email: string; name: string; phone: string; user: string; periods: Period[] }
export interface Renewal extends Period { customer: Customer; days: number }

const DEAD = ["ملغي", "مستني دفع"];
/** كانفا بالكتاب ومن غيره اشتراك واحد */
export const family = (pack: string) => { const p = partsOf(pack).product; return p === BUNDLE || p.startsWith("كانفا") ? "كانفا" : p; };
export const daysTo = (day: string, today: string) => Math.round((Date.parse(day) - Date.parse(today)) / 864e5);

/** البيعة اتكتبت في الشيت قبل ما نقراه، فالشيت هو الأصح (أحمد ممكن يكون عدّل فيه) */
const inSheet = (s: SaleRow, readAt: string) => s.steps.sheet.state === "done" && s.updatedAt < readAt;

/** الشيت فيه كل القديم، وقاعدة البيانات فيها آخر البيعات اللي الشيت لسه مقراهاش */
export function customers(subs: SheetSub[], sales: SaleRow[], readAt = ""): Map<string, Customer> {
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
  for (const s of [...sales].reverse()) if (!s.cancelled && !inSheet(s, readAt)) put(s.email, "", s.phone ?? "", s.whatsapp ?? "", s.paid || s.endsOn ? { product: family(s.pack), pack: s.pack, amount: s.amount, end: s.endsOn ?? "" } : null);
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

/** يوزر واتساب من غير @ أو أول اللينك. فاضي لو مش مكتوب زي يوزرات واتساب */
export function handle(user: string) {
  const u = latin(user).trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?wa\.me\//, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  return /^(?=.*[a-z])[a-z0-9_](?:\.?[a-z0-9_]){2,34}$/.test(u) && u.length <= 35 && !u.startsWith("www.") ? u : "";
}
export function dial(phone: string) {
  let d = latin(phone).replace(/\D/g, "").replace(/^00/, "");
  if (/^01\d{9}$/.test(d)) d = `2${d}`;
  else if (/^1\d{9}$/.test(d)) d = `20${d}`;
  return d.length >= 11 && d.length <= 15 && !d.startsWith("0") ? d : "";
}
/** بالرقم، ولو مفيش فباليوزر. من غيرهم واتساب بيفتح ويختار هو المحادثة */
export function whatsapp(phone: string, text: string, user = "") {
  return `https://wa.me/${dial(phone) || handle(user)}${text && `?text=${encodeURIComponent(text)}`}`;
}
/** لازم رقم أو يوزر، واللي اتكتب منهم يبقى مظبوط. القديم اللي متلمسش (was) مبيوقفش الحفظ */
export function reachError(phone: string, user: string, was = { phone: "", user: "" }) {
  if (!phone.trim() && !user.trim()) return "اكتب رقم الموبايل أو يوزر واتساب، واحد منهم على الأقل";
  if (phone.trim() !== was.phone && phone.trim() && !dial(phone)) return "رقم الموبايل ناقص أو فيه غلطة";
  if (user.trim() !== was.user && user.trim() && !handle(user)) return "يوزر واتساب بيبقى حروف إنجليزي وأرقام ونقطة و _ بس، من 3 لـ 35 حرف";
  return "";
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

/** عميل زي ما هو في الشيت: صفه في «العملاء» وكل اشتراكاته */
export interface Person { key: string; name: string; phone: string; user: string; email: string; status: string; note: string; clients: SheetClient[]; subs: SheetSub[] }
const tail = (phone: string) => { const d = latin(phone).replace(/\D/g, "").slice(-10); return d.length === 10 ? d : ""; };

/** بيجمّع الصفوف بالإيميل، واللي من غير إيميل بالموبايل. آخر واحد اشترى الأول */
export function people({ subs, loose, clients }: SheetData): Person[] {
  const list: Person[] = [];
  const byMail = new Map<string, Person>(), byPhone = new Map<string, Person>();
  const find = (email: string, phone: string) => {
    if (email && byMail.has(email)) return byMail.get(email)!;
    const p = tail(phone) ? byPhone.get(tail(phone)) : undefined;
    // نفس الموبايل بإيميلين مختلفين = عميلين
    return p && !(email && p.email) ? p : null;
  };
  const add = (x: { email: string; phone: string; user: string }) => {
    let p = find(x.email, x.phone);
    if (!p) list.push((p = { key: "", name: "", phone: "", user: "", email: "", status: "", note: "", clients: [], subs: [] }));
    p.email ||= x.email;
    p.phone ||= x.phone;
    p.user ||= x.user;
    if (x.email) byMail.set(x.email, p);
    if (tail(x.phone) && !byPhone.has(tail(x.phone))) byPhone.set(tail(x.phone), p);
    return p;
  };
  for (const s of [...subs, ...loose].sort((a, b) => (b.r ?? 0) - (a.r ?? 0))) add(s).subs.push(s);
  for (const c of [...(clients ?? [])].sort((a, b) => b.r - a.r)) {
    const p = add(c);
    p.clients.push(c);
    p.name ||= c.name;
    p.status ||= c.status;
    p.note ||= c.note;
  }
  for (const p of list) p.key = p.email || (p.clients[0] ? `c${p.clients[0].r}` : `s${p.subs[0].r}`);
  return list;
}
/** بيعة في سجل الأيام. sale = متسجلة من التطبيق، فينفع يتعمل عليها حاجة */
export interface Entry { id: string; day: string; name: string; email: string; phone: string; user: string; pack: string; amount: number; status: string; again: boolean; person: string; sale?: SaleRow }

/** كل البيعات: الشيت هو الأصل، وبيعات التطبيق اللي لسه موصلتوش بتتزوّد. الأحدث الأول */
export function entries(sheet: SheetData | null, sales: SaleRow[]): Entry[] {
  const free = [...sales];
  const list: Entry[] = [];
  const put = (e: Omit<Entry, "again">) => list.push({ ...e, again: false });
  for (const p of sheet ? people(sheet) : []) {
    // الأحدث الأول في الاتنين، فكل بيعة بتقابل صفها
    for (const s of [...p.subs].sort((a, b) => b.on.localeCompare(a.on) || (b.r ?? 0) - (a.r ?? 0))) {
      const at = s.email ? free.findIndex((x) => x.email === s.email && x.pack === s.pack && cairoDay(new Date(x.createdAt)) <= (s.on || "9")) : -1;
      const sale = at < 0 ? undefined : free.splice(at, 1)[0];
      put({ id: `r${s.r}`, day: s.on, name: p.name, email: s.email, phone: s.phone || p.phone, user: s.user || p.user, pack: s.pack, amount: s.a, status: s.status, person: p.key, sale });
    }
  }
  for (const s of free) put({ id: s.id, day: cairoDay(new Date(s.createdAt)), name: "", email: s.email, phone: s.phone ?? "", user: s.whatsapp ?? "", pack: s.pack, amount: s.received, status: s.cancelled ? "ملغي" : s.paid || s.early ? "نشط" : "مستني دفع", person: "", sale: s });
  // «تجديد» = نفس العميل كان واخد نفس الخدمة في يوم قبله
  const first = new Map<string, string>();
  const who = (e: Entry) => `${e.email || e.person}|${family(e.pack)}`;
  for (const e of list) if (e.day && !DEAD.includes(e.status) && e.day < (first.get(who(e)) ?? "9")) first.set(who(e), e.day);
  for (const e of list) e.again = !DEAD.includes(e.status) && (first.get(who(e)) ?? "9") < e.day;
  const order = (e: Entry) => e.sale?.createdAt ?? "";
  return list.sort((a, b) => b.day.localeCompare(a.day) || order(b).localeCompare(order(a)) || b.id.localeCompare(a.id, "en", { numeric: true }));
}
export const isCanva = (pack: string) => family(pack) === "كانفا";
/** الملغي بيبان بس مبيتحسبش */
export function tally(list: Entry[]) {
  const live = list.filter((e) => e.status !== "ملغي");
  return { count: live.length, amount: live.reduce((n, e) => n + e.amount, 0) };
}
export function searchPeople(list: Person[], text: string) {
  const t = latin(text).trim().toLowerCase();
  if (!t) return list;
  const digits = t.replace(/\D/g, "").replace(/^0+/, "");
  const phone = digits.length > 3 && !/[^\d\s+()-]/.test(t);
  return list.filter((p) => [p.name, p.email, p.user, p.note].some((v) => v.toLowerCase().includes(t)) || (phone && p.phone.replace(/\D/g, "").includes(digits)));
}
