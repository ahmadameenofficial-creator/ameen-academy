// من غير أي كود سيرفر، عشان الواجهة بتستخدمه كمان
export interface Pack { name: string; months: number; book: boolean; course: boolean }
export const TERMS = [
  { label: "شهر", months: 1 },
  { label: "شهرين", months: 2 },
  { label: "3 شهور", months: 3 },
  { label: "6 شهور", months: 6 },
  { label: "سنة", months: 12 },
];
export const ONCE = "مرة واحدة";
export const BUNDLE = "كانفا + الكتاب";
export const OTHER = "خدمة تانية";
/** اللي بيتباع بالمدة. الأسماء اللي بتنزل في الشيت لازم تفضل زي PACKAGES في sheet-link.gs */
export const PRODUCTS = ["كانفا", BUNDLE, "GPT", "CapCut", "كتاب", OTHER];
export const hasTerms = (product: string) => product !== BUNDLE && product !== "كتاب";

/** كانفا + سنة = «كانفا فقط»، وده اسمها في الشيت من زمان */
export function packOf(product: string, term: string) {
  if (!hasTerms(product)) return product;
  if (product === "كانفا") return term === "سنة" ? "كانفا فقط" : `كانفا فقط - ${term}`;
  return term === ONCE ? product : `${product} - ${term}`;
}
export function partsOf(pack: string) {
  if (pack === "كانفا فقط") return { product: "كانفا", term: "سنة" };
  const at = pack.lastIndexOf(" - ");
  const term = at > 0 ? pack.slice(at + 3) : "";
  if (!TERMS.some((t) => t.label === term)) return { product: pack, term: hasTerms(pack) ? ONCE : "" };
  const name = pack.slice(0, at);
  return { product: name === "كانفا فقط" ? "كانفا" : name, term };
}
/** الهدايا بتتبعت مع كانفا والكتاب بس، إلا لو أحمد فتحها بنفسه */
export function packInfo(pack: string): Pack | null {
  if (pack === BUNDLE) return { name: pack, months: 12, book: true, course: true };
  if (pack === "كتاب") return { name: pack, months: 0, book: true, course: true };
  const { product, term } = partsOf(pack);
  if (product.length < 2 || product.length > 40 || product === OTHER || /[\r\n]/.test(pack)) return null;
  if (term === ONCE && ["كانفا", "GPT", "CapCut"].includes(product)) return null;
  return { name: pack, months: TERMS.find((t) => t.label === term)?.months ?? 0, book: false, course: product === "كانفا" };
}
export const METHODS = ["إنستا", "فودافون كاش"] as const;

export type Step = "course" | "email" | "sheet";
export type StepState = "none" | "todo" | "running" | "done" | "failed" | "waiting";

export interface SaleRow {
  id: string;
  email: string;
  phone: string | null;
  whatsapp: string | null;
  pack: string;
  amount: number;
  method: string;
  wantBook: boolean;
  wantCourse: boolean;
  paid: boolean;
  received: number; // اللي وصل فعلاً
  dueOn: string | null; // اليوم اللي قال هيدفع فيه
  early: boolean; // اشتغل قبل ما يكمّل
  cancelled: boolean;
  createdAt: string;
  updatedAt: string;
  parts: number; // اتدفعت على كام مرة
  endsOn: string | null;
  steps: Record<Step, { state: StepState; error: string | null }>;
}

/** صف من شيت الاشتراكات */
export interface SheetSub { email: string; name: string; user: string; phone: string; pack: string; a: number; on: string; status: string; end: string; r?: number; k?: string; w?: string; note?: string }
/** صف من شيت العملاء. k = بصمة الصف وقت ما اتقرا */
export interface SheetClient { r: number; k: string; name: string; phone: string; user: string; email: string; status: string; note: string }
/** الشيت زي ما اتقرا. at = امتى بساعة السيرفر */
export interface SheetData { subs: SheetSub[]; loose: SheetSub[]; clients: SheetClient[] | null; test: boolean; at: string }

export type ClientSet = Partial<Record<"name" | "phone" | "user" | "email" | "status" | "note", string>>;
export type SubSet = Partial<Record<"email" | "phone" | "user" | "pack" | "on" | "end" | "w" | "status" | "note", string>> & { a?: number };
/** تعديل عميل واحد: الخانات اللي اتغيرت بس */
export interface PersonEdit {
  id: string;
  email: string; // الإيميل القديم
  contact: { email?: string; phone?: string; user?: string };
  clients: { r: number; k: string; set: ClientSet }[];
  subs: { r: number; k: string; set: SubSet; income: boolean; was: { pack: string; a: number; on: string } }[];
  add: ClientSet | null;
  summary: string;
}

/** يوم القاهرة: 2026-12-24 */
export const cairoDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);
export const cairoClock = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

/** 31 يناير + شهر = 28 فبراير */
export function addMonths(day: string, months: number) {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
