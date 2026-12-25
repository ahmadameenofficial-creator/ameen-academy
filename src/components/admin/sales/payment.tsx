"use client";

import { useRef, useState } from "react";
import { IconLoader2 } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { left } from "@/lib/sales/customers";
import { cairoDay, METHODS, type SaleRow } from "@/lib/sales/shared";
import { Choices, day, field, Label, main, money, piastres, soft } from "./parts";

export type Act = (body: object) => Promise<boolean>;
const plus = (n: number) => new Date(Date.parse(cairoDay()) + n * 864e5).toISOString().slice(0, 10);
const QUICK: [string, number][] = [["بكرة", 1], ["بعد بكرة", 2], ["بعد أسبوع", 7]];

/** هيدفع امتى: زرار سريع أو يوم من النتيجة. دوسة تانية على نفس الزرار بتشيله */
export function DuePick({ title, value, onChange }: { title: string; value: string; onChange: (v: string) => void }) {
  const quick = QUICK.find(([, n]) => plus(n) === value)?.[0] ?? "";
  return (
    <div className="space-y-2">
      <Choices title={title} options={QUICK.map(([t]) => t)} value={quick} onPick={(t) => onChange(t === quick ? "" : plus(QUICK.find((q) => q[0] === t)![1]))} />
      <Label text="أو اختار يوم"><input type="date" min={cairoDay()} className={field} value={value} onChange={(e) => onChange(e.target.value)} /></Label>
      <p className="text-sm text-muted-foreground">{value ? `هفكّرك بيه يوم ${day(value)}.` : "لو محددش يوم، سيبها فاضية."}</p>
    </div>
  );
}

/** دفعة على بيعة مفتوحة. الباقي كله مكتوب جاهز */
export function PayBox({ s, busy, act, onClose }: { s: SaleRow; busy: boolean; act: Act; onClose: (paid: boolean) => void }) {
  const rest = left(s);
  const [text, setText] = useState(String(rest / 100));
  const [method, setMethod] = useState(s.method);
  const [due, setDue] = useState("");
  const [error, setError] = useState("");
  const id = useRef("");
  const amount = piastres(text);
  async function save() {
    if (!amount) return setError("اكتب المبلغ بالأرقام");
    if (amount > rest) return setError(`الباقي ${money(rest)} جنيه بس`);
    // نفس الرقم لحد ما الدفعة تتحفظ، فالدوسة المكررة مبتسجلش مرتين
    id.current ||= crypto.randomUUID();
    if (await act({ action: "pay", id: s.id, payment: id.current, amount, method, due: amount < rest ? due : "" })) onClose(true);
    else setError("الدفعة متسجلتش. جرّب تاني.");
  }
  return (
    <div className="basis-full space-y-4 rounded-2xl border border-border p-4">
      <Label text="دفع كام؟"><input inputMode="decimal" dir="ltr" autoComplete="off" maxLength={10} className={cn(field, "text-xl font-bold")} value={text} onFocus={(e) => e.target.select()} onChange={(e) => { setText(e.target.value); setError(""); }} /></Label>
      <Choices title="على إيه؟" options={METHODS} value={method} onPick={setMethod} />
      {amount > 0 && amount < rest && <DuePick title={`هيدفع الباقي (${money(rest - amount)}) امتى؟`} value={due} onChange={setDue} />}
      <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">{error}</p>
      <button type="button" disabled={busy} onClick={save} className={cn(main, "w-full bg-brand-500 text-white")}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}سجّل{amount > 0 && ` ${money(amount)} جنيه`}</button>
      <button type="button" onClick={() => onClose(false)} className={cn(soft, "w-full")}>رجوع</button>
    </div>
  );
}

export function DueBox({ s, busy, act, onClose }: { s: SaleRow; busy: boolean; act: Act; onClose: () => void }) {
  const [due, setDue] = useState(s.dueOn ?? "");
  return (
    <div className="basis-full space-y-4 rounded-2xl border border-border p-4">
      <DuePick title="هيدفع امتى؟" value={due} onChange={setDue} />
      <button type="button" disabled={busy} onClick={async () => { if (await act({ action: "due", id: s.id, due })) onClose(); }} className={cn(main, "w-full bg-brand-500 text-white")}>احفظ الميعاد</button>
      <button type="button" onClick={onClose} className={cn(soft, "w-full")}>رجوع</button>
    </div>
  );
}
