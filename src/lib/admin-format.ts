// أرقام لاتينية في لوحة التحكم كلها، عشان تبقى زي باقي الموقع وسهلة في المقارنة
const LOCALE = "ar-EG-u-nu-latn";
const TZ = "Africa/Cairo";

export const num = (n: number) => new Intl.NumberFormat(LOCALE).format(n);
export const money = (piasters: number) => `${num(Math.round(piasters / 100))} جنيه`;
export const day = (d: Date | string) =>
  new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date(d));
export const dateTime = (d: Date | string) =>
  new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(d));

/** plural(3, ["طالب", "طالبين", "طلاب"]) = "3 طلاب" */
export function plural(n: number, [one, two, few]: [string, string, string]): string {
  if (n === 1) return one.endsWith("ة") ? `${one} واحدة` : `${one} واحد`;
  if (n === 2) return two;
  return `${num(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : one}`;
}

export function ago(d: Date | string | null, now = Date.now()): string {
  if (!d) return "لسه";
  const mins = Math.floor((now - new Date(d).getTime()) / 60_000);
  if (mins < 1) return "دلوقتي";
  if (mins < 60) return `من ${plural(mins, ["دقيقة", "دقيقتين", "دقايق"]).replace(/ واحدة?$/, "")}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `من ${plural(hours, ["ساعة", "ساعتين", "ساعات"]).replace(/ واحدة?$/, "")}`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `من ${plural(days, ["يوم", "يومين", "أيام"]).replace(/ واحدة?$/, "")}`;
  return day(d);
}
