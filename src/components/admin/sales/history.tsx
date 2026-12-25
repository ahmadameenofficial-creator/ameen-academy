"use client";

import { useState } from "react";
import { IconAlertTriangle, IconBook, IconCheck, IconClock, IconLoader2, IconRefresh, IconSchool, IconTable, type Icon } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { dueText, isDue, latin, left, owing, saleText, whatsapp } from "@/lib/sales/customers";
import { cairoDay, type SaleRow, type Step } from "@/lib/sales/shared";
import { Choices, day, field, main, Message, money, soft, when } from "./parts";
import { DueBox, PayBox, type Act } from "./payment";

const failing = (s: SaleRow) => Object.values(s.steps).some((x) => x.state === "failed");
const FILTERS: Record<string, (s: SaleRow) => boolean> = { "الكل": () => true, "مستنية الدفع": (s) => left(s) > 0, "محتاجة تتراجع": failing };

export function History({ sales, busy, act, first = "الكل" }: { sales: SaleRow[]; busy: boolean; act: Act; first?: string }) {
  const [filter, setFilter] = useState(first);
  const [q, setQ] = useState("");
  const text = latin(q).trim().toLowerCase();
  const list = (filter === "مستنية الدفع" ? owing(sales) : sales.filter(FILTERS[filter])).filter((s) => !text || [s.email, s.phone, s.whatsapp, s.pack].some((v) => v?.toLowerCase().includes(text)));
  const waiting = owing(sales);
  if (!sales.length) return <p className="py-6 text-center text-muted-foreground">أول بيعة هتظهر هنا.</p>;
  return (
    <section className="space-y-4">
      {waiting.length > 0 && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">مستني {money(waiting.reduce((n, s) => n + left(s), 0))} جنيه من {waiting.length === 1 ? "بيعة واحدة" : waiting.length === 2 ? "بيعتين" : `${waiting.length} ${waiting.length < 11 ? "بيعات" : "بيعة"}`}.</p>}
      <input type="search" aria-label="دوّر في المبيعات" placeholder="دوّر بالإيميل أو الموبايل أو الخدمة" className={field} value={q} onChange={(e) => setQ(e.target.value)} />
      <Choices title="اعرض" options={Object.keys(FILTERS)} value={filter} onPick={setFilter} />
      {list.length === 0 ? <p className="py-6 text-center text-muted-foreground">مفيش حاجة هنا.</p> : (
        <ul className="divide-y divide-border border-y border-border">{list.map((s) => <li key={s.id}><Sale s={s} busy={busy} act={act} /></li>)}</ul>
      )}
    </section>
  );
}

export function Sale({ s, busy, act, onPaid }: { s: SaleRow; busy: boolean; act: Act; onPaid?: () => void }) {
  const [box, setBox] = useState<"" | "pay" | "due" | "cancel">("");
  const rest = left(s);
  const today = cairoDay();
  const sent = s.paid || s.early;
  const text = saleText(s);
  const { course, email, sheet } = s.steps;
  // الكتاب والكورس في رسالة واحدة، فلو الرسالة وقعت الاتنين موصلوش
  const steps: { label: string; icon: Icon; state: string; error: string | null; retry: Step }[] = [{ label: "الشيت", icon: IconTable, ...sheet, retry: "sheet" }];
  if (sent && s.wantBook) steps.push({ label: "الكتاب", icon: IconBook, ...email, retry: "email" });
  if (sent && s.wantCourse) {
    const mail = email.state !== "done" && !(course.state === "failed");
    steps.push({ label: "الكورس", icon: IconSchool, ...(mail ? email : course), retry: mail ? "email" : "course" });
  }
  const failed = steps.filter((x, i) => x.state === "failed" && steps.findIndex((y) => y.retry === x.retry) === i);
  return (
    <div className="py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold" dir="ltr" style={{ textAlign: "right" }}>{s.email}</p>
          <p className="text-sm text-muted-foreground"><bdi>{s.pack}</bdi>، {s.method}{s.cancelled && <strong className="text-foreground">، ملغية</strong>}</p>
          {rest > 0 && <p className={cn("text-sm font-bold", isDue(s, today) ? "text-red-800" : "text-amber-800")}>{s.received > 0 && `دفع ${money(s.received)}، باقي ${money(rest)}. `}{dueText(s.dueOn, today)}</p>}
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
          {!box && rest > 0 && <button type="button" disabled={busy} onClick={() => setBox("pay")} className={cn(main, "min-h-11 flex-1 basis-full bg-brand-500 py-2.5 text-white")}>سجّل اللي دفعه</button>}
          {!box && <Message href={whatsapp(s.phone ?? "", text)} text={text} label={s.paid ? "ابعت تأكيد" : "فكّره يدفع"} />}
          {!box && rest > 0 && <button type="button" disabled={busy} onClick={() => setBox("due")} className={soft}>غيّر الميعاد</button>}
          {!box && rest > 0 && <button type="button" disabled={busy} onClick={() => setBox("cancel")} className={soft}>إلغاء</button>}
          {box === "pay" && <PayBox s={s} busy={busy} act={act} onClose={(ok) => { setBox(""); if (ok) onPaid?.(); }} />}
          {box === "due" && <DueBox s={s} busy={busy} act={act} onClose={() => setBox("")} />}
          {box === "cancel" && (
            <>
              <p className="basis-full text-sm font-semibold">تلغي البيعة دي؟ هتتعلم «ملغي» في الشيت.{s.received > 0 && ` الـ${money(s.received)} جنيه اللي دفعها هتفضل في الدخل.`}</p>
              <button type="button" disabled={busy} onClick={() => { setBox(""); void act({ action: "cancel", id: s.id }); }} className={cn(soft, "border-foreground bg-foreground text-background hover:bg-foreground")}>الغيها</button>
              <button type="button" onClick={() => setBox("")} className={soft}>سيبها</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
