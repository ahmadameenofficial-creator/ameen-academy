"use client";

import { useState } from "react";
import { IconAlertTriangle, IconBook, IconCheck, IconClock, IconLoader2, IconRefresh, IconSchool, IconTable, type Icon } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { latin, saleText, whatsapp } from "@/lib/sales/customers";
import type { SaleRow, Step } from "@/lib/sales/shared";
import { Choices, day, field, main, Message, money, soft, when } from "./parts";

const failing = (s: SaleRow) => Object.values(s.steps).some((x) => x.state === "failed");
const FILTERS: Record<string, (s: SaleRow) => boolean> = { "الكل": () => true, "مستنية الدفع": (s) => !s.paid && !s.cancelled, "محتاجة تتراجع": failing };

export function History({ sales, busy, act }: { sales: SaleRow[]; busy: boolean; act: (body: object) => void }) {
  const [filter, setFilter] = useState("الكل");
  const [q, setQ] = useState("");
  const text = latin(q).trim().toLowerCase();
  const list = sales.filter(FILTERS[filter]).filter((s) => !text || [s.email, s.phone, s.whatsapp, s.pack].some((v) => v?.toLowerCase().includes(text)));
  const waiting = sales.filter(FILTERS["مستنية الدفع"]);
  if (!sales.length) return <p className="py-6 text-center text-muted-foreground">أول بيعة هتظهر هنا.</p>;
  return (
    <section className="space-y-4">
      {waiting.length > 0 && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">مستني {money(waiting.reduce((n, s) => n + s.amount, 0))} جنيه من {waiting.length === 1 ? "بيعة واحدة" : waiting.length === 2 ? "بيعتين" : `${waiting.length} ${waiting.length < 11 ? "بيعات" : "بيعة"}`}.</p>}
      <input type="search" aria-label="دوّر في المبيعات" placeholder="دوّر بالإيميل أو الموبايل أو الخدمة" className={field} value={q} onChange={(e) => setQ(e.target.value)} />
      <Choices title="اعرض" options={Object.keys(FILTERS)} value={filter} onPick={setFilter} />
      {list.length === 0 ? <p className="py-6 text-center text-muted-foreground">مفيش حاجة هنا.</p> : (
        <ul className="divide-y divide-border border-y border-border">{list.map((s) => <li key={s.id}><Sale s={s} busy={busy} act={act} /></li>)}</ul>
      )}
    </section>
  );
}

export function Sale({ s, busy, act }: { s: SaleRow; busy: boolean; act: (body: object) => void }) {
  const [sure, setSure] = useState(false);
  const text = saleText(s);
  const { course, email, sheet } = s.steps;
  // الكتاب والكورس في رسالة واحدة، فلو الرسالة وقعت الاتنين موصلوش
  const steps: { label: string; icon: Icon; state: string; error: string | null; retry: Step }[] = [{ label: "الشيت", icon: IconTable, ...sheet, retry: "sheet" }];
  if (s.paid && s.wantBook) steps.push({ label: "الكتاب", icon: IconBook, ...email, retry: "email" });
  if (s.paid && s.wantCourse) {
    const mail = email.state !== "done" && !(course.state === "failed");
    steps.push({ label: "الكورس", icon: IconSchool, ...(mail ? email : course), retry: mail ? "email" : "course" });
  }
  const failed = steps.filter((x, i) => x.state === "failed" && steps.findIndex((y) => y.retry === x.retry) === i);
  return (
    <div className="py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold" dir="ltr" style={{ textAlign: "right" }}>{s.email}</p>
          <p className="text-sm text-muted-foreground"><bdi>{s.pack}</bdi>، {s.method}{s.cancelled ? <strong className="text-foreground">، ملغية</strong> : !s.paid && <strong className="text-amber-800">، مستنية الدفع</strong>}</p>
          <p className="text-xs text-muted-foreground">{when(s.createdAt)}{s.endsOn && `، ينتهي ${day(s.endsOn)}`}</p>
        </div>
        <p className="shrink-0 text-lg font-bold tabular-nums">{money(s.amount)}</p>
      </div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {steps.map(({ label, state }) => {
          const run = state === "todo" || state === "running";
          const Mark = run ? IconLoader2 : state === "done" ? IconCheck : state === "failed" ? IconAlertTriangle : IconClock;
          return (
            <li key={label} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", state === "done" ? "bg-emerald-50 text-emerald-800" : state === "failed" ? "bg-red-50 text-red-800" : "bg-muted text-foreground")}>
              <Mark size={14} aria-hidden className={run ? "animate-spin" : undefined} />{label}{state === "failed" ? ": فشل" : state === "waiting" ? ": مستني يعمل حساب" : run ? ": شغال" : ""}
            </li>
          );
        })}
      </ul>
      {failed.map((f) => (
        <div key={f.retry} className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm text-red-800">{f.error}</p>
          <button type="button" disabled={busy} onClick={() => act({ action: "retry", id: s.id, step: f.retry, force: f.retry === "sheet" && !!f.error?.startsWith("نفس الإيميل") })} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold">
            <IconRefresh size={16} aria-hidden />{f.error?.startsWith("نفس الإيميل") ? "سجّلها برضو" : "جرّب تاني"}
          </button>
        </div>
      ))}
      {!s.cancelled && (
        <div className="mt-3 flex flex-wrap gap-2">
          {!s.paid && !sure && <button type="button" disabled={busy} onClick={() => act({ action: "pay", id: s.id })} className={cn(main, "min-h-11 flex-1 basis-full bg-brand-500 py-2.5 text-white")}>تم الدفع</button>}
          {!sure && <Message href={whatsapp(s.phone ?? "", text)} text={text} label={s.paid ? "ابعت تأكيد" : "فكّره يدفع"} />}
          {!s.paid && !sure && <button type="button" disabled={busy} onClick={() => setSure(true)} className={soft}>إلغاء</button>}
          {sure && (
            <>
              <p className="basis-full text-sm font-semibold">تلغي البيعة دي؟ هتتعلم «ملغي» في الشيت.</p>
              <button type="button" disabled={busy} onClick={() => { setSure(false); act({ action: "cancel", id: s.id }); }} className={cn(soft, "border-foreground bg-foreground text-background hover:bg-foreground")}>الغيها</button>
              <button type="button" onClick={() => setSure(false)} className={soft}>سيبها</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
