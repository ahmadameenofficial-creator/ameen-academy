// من غير أي كود سيرفر، عشان الواجهة بتستخدمه كمان
export const PACKS = [
  { name: "كانفا + الكتاب", months: 12, book: true },
  { name: "كانفا فقط", months: 12, book: false },
  { name: "كانفا فقط - شهر", months: 1, book: false },
  { name: "كانفا فقط - شهرين", months: 2, book: false },
  { name: "كتاب", months: 0, book: true },
] as const;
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
  createdAt: string;
  endsOn: string | null;
  steps: Record<Step, { state: StepState; error: string | null }>;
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
