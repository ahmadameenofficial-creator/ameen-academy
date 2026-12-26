"use client";

import { useState } from "react";
import { IconBrandWhatsapp, IconCheck, IconCopy } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { dial, handle, whatsapp } from "@/lib/sales/customers";

/** يقبل الأرقام العربي: ٣٠٠ أو 300.5، ويرجّع قرش */
export function piastres(text: string) {
  const s = text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s,٬]/g, "").replace("٫", ".");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : 0;
}
export const money = (v: number) => (v / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const cairo = (o: Intl.DateTimeFormatOptions, timeZone = "Africa/Cairo") => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone, ...o });
export const when = (iso: string) => cairo({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
export const day = (d: string) => cairo({ day: "numeric", month: "long", year: "numeric" }, "UTC").format(new Date(d));

export const field = "h-12 w-full rounded-2xl border border-border bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const main = "inline-flex min-h-[3.25rem] items-center justify-center gap-2 rounded-full px-6 py-3.5 text-base font-bold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50";

export const soft = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-background px-4 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-semibold">{text}</span>{children}</label>;
}

/** الرقم وتحته اليوزر، وجنب كل واحد زرار يفتح محادثته */
export function Reach({ phone, user, onPhone, onUser }: { phone: string; user: string; onPhone: (v: string) => void; onUser: (v: string) => void }) {
  const chat = (href: string, label: string) => href && <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="grid size-12 shrink-0 place-items-center rounded-2xl border border-border text-emerald-700 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconBrandWhatsapp size={22} aria-hidden /></a>;
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm text-muted-foreground">لازم تكتب الرقم أو اليوزر، واحد منهم كفاية</legend>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Label text="الموبايل"><input type="tel" dir="ltr" autoComplete="off" maxLength={30} className={field} value={phone} onChange={(e) => onPhone(e.target.value)} /></Label></div>
        {chat(dial(phone) && whatsapp(phone, ""), "افتح واتساب بالرقم")}
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Label text="يوزر واتساب"><input dir="ltr" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={80} className={field} value={user} onChange={(e) => onUser(e.target.value)} /></Label></div>
        {chat(handle(user) && whatsapp("", "", user), "افتح واتساب باليوزر")}
      </div>
    </fieldset>
  );
}

export function Choices({ title, options, value, onPick }: { title: string; options: readonly string[]; value: string; onPick: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={o === value} onClick={() => onPick(o)}
            className={cn("min-h-12 rounded-full border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", o === value ? "border-brand-500 bg-brand-500 font-bold text-white" : "border-border bg-background")}>
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** اختيار أكتر من واحد: اللي هيتبعت للعميل */
export function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn("inline-flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-brand-500 bg-brand-50 font-bold text-brand-800" : "border-border bg-background text-muted-foreground")}>
      <span aria-hidden className={cn("grid size-5 place-items-center rounded-full border", on ? "border-brand-500 bg-brand-500 text-white" : "border-border")}>{on && <IconCheck size={13} stroke={3} />}</span>
      {label}
    </button>
  );
}

/** الرسالة بتتفتح جاهزة في واتساب، وهو اللي بيدوس إرسال */
export function Message({ href, text, label = "واتساب", onSend }: { href: string; text: string; label?: string; onSend?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onSend} className={soft}><IconBrandWhatsapp size={18} aria-hidden />{label}</a>
      <button type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); onSend?.(); setTimeout(() => setCopied(false), 2000); }).catch(() => {})} className={soft}>
        {copied ? <IconCheck size={17} aria-hidden /> : <IconCopy size={17} aria-hidden />}{copied ? "اتنسخت" : "انسخ الرسالة"}
      </button>
    </>
  );
}
