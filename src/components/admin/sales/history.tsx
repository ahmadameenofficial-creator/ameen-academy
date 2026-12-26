"use client";

import { useMemo, useState } from "react";
import { IconAlertTriangle, IconBook, IconCheck, IconClock, IconLoader2, IconRefresh, IconSchool, IconTable, type Icon } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { daysTo, dueText, entries, isCanva, isDue, latin, left, owing, saleText, tally, whatsapp, type Entry } from "@/lib/sales/customers";
import { cairoDay, type SaleRow, type SheetData, type Step } from "@/lib/sales/shared";
import { Choices, day, field, main, Message, money, soft, when } from "./parts";
import { DueBox, PayBox, type Act } from "./payment";

const failing = (s: SaleRow) => Object.values(s.steps).some((x) => x.state === "failed");
const OPEN = "مستنية الدفع", BROKEN = "محتاجة تتراجع", CANVA = "كانفا";
const DAYS = 7;

const howMany = (n: number) => (n === 1 ? "بيعة واحدة" : n === 2 ? "بيعتين" : `${n} ${n < 11 ? "بيعات" : "بيعة"}`);
const dayTitle = (d: string, today: string) => (!d ? "من غير تاريخ" : daysTo(d, today) === 0 ? "النهارده" : daysTo(d, today) === -1 ? "امبارح" : day(d));

interface HistoryProps { sales: SaleRow[]; sheet: SheetData | null; note: string; busy: boolean; act: Act; first?: string; onPerson: (key: string) => void }
/** سجل البيع يوم بيوم. القديم من الشيت، والجديد من التطبيق */
export function History({ sales, sheet, note, busy, act, first = "الكل", onPerson }: HistoryProps) {
  const [filter, setFilter] = useState(first);
  const [q, setQ] = useState("");
  const [max, setMax] = useState(DAYS);
  const [open, setOpen] = useState("");
  const today = cairoDay();
  const all = useMemo(() => entries(sheet, sales), [sheet, sales]);
  const text = latin(q).trim().toLowerCase();
  const digits = /[^\d\s+()-]/.test(text) ? "" : text.replace(/\D/g, "").replace(/^0+/, "");
  const fits = (e: { name?: string; email: string; phone: string | null; user?: string; pack: string }) => !text || [e.name, e.email, e.user, e.pack].some((v) => v?.toLowerCase().includes(text)) || (digits.length > 3 && !!e.phone?.replace(/\D/g, "").includes(digits));
  const waiting = owing(sales);
  const broken = sales.filter(failing);
  // اللي محتاج شغل بيفضل كروت كاملة، والباقي سطر لكل بيعة
  const cards = filter === OPEN ? waiting : filter === BROKEN ? broken : null;
  const found = cards ? [] : all.filter((e) => (filter !== CANVA || isCanva(e.pack)) && fits(e));
  const byDay = new Map<string, Entry[]>();
  for (const e of found) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  const month = tally(found.filter((e) => e.day.startsWith(today.slice(0, 7))));
  const list = cards?.filter((s) => fits({ ...s, user: s.whatsapp ?? "" }));
  const none = <p className="py-6 text-center text-muted-foreground">{all.length ? "مفيش حاجة هنا." : "أول بيعة هتظهر هنا."}</p>;
  return (
    <section className="space-y-4">
      {waiting.length > 0 && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">مستني {money(waiting.reduce((n, s) => n + left(s), 0))} جنيه من {howMany(waiting.length)}.</p>}
      <input type="search" aria-label="دوّر في المبيعات" placeholder="دوّر بالاسم أو الموبايل أو الخدمة" autoComplete="off" className={field} value={q} onChange={(e) => { setQ(e.target.value); setMax(DAYS); }} />
      <Choices title="اعرض" options={["الكل", CANVA, ...(waiting.length || filter === OPEN ? [OPEN] : []), ...(broken.length || filter === BROKEN ? [BROKEN] : [])]} value={filter} onPick={(v) => { setFilter(v); setMax(DAYS); setOpen(""); }} />
      {note && !cards && <p role="status" className="text-sm text-muted-foreground">{note}</p>}
      {list ? (list.length === 0 ? none : <ul className="divide-y divide-border border-y border-border">{list.map((s) => <li key={s.id}><Sale s={s} busy={busy} act={act} /></li>)}</ul>) : found.length === 0 ? none : (
        <>
          {month.count > 0 && !text && <p className="text-sm text-muted-foreground">الشهر ده: <strong className="text-foreground">{howMany(month.count)}، {money(month.amount)} جنيه</strong></p>}
          {[...byDay].slice(0, max).map(([d, rows]) => {
            const t = tally(rows);
            return (
              <section key={d || "none"}>
                <h2 className="flex items-baseline justify-between gap-3 pb-1 pt-3"><span className="text-lg font-bold">{dayTitle(d, today)}</span><span className="shrink-0 text-sm tabular-nums text-muted-foreground">{howMany(t.count)}، {money(t.amount)} جنيه</span></h2>
                <ul className="divide-y divide-border border-y border-border">
                  {rows.map((e) => (
                    <li key={e.id}>
                      <button type="button" aria-expanded={e.sale ? open === e.id : undefined} onClick={() => (e.sale ? setOpen(open === e.id ? "" : e.id) : onPerson(e.person))} className="flex min-h-16 w-full items-center justify-between gap-3 py-3 text-start hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold"><bdi>{e.name || e.email || e.phone || e.user || "من غير بيانات"}</bdi></span>
                          <span className="block truncate text-sm text-muted-foreground"><bdi dir="rtl"><bdi>{e.pack}</bdi>{e.again && "، تجديد"}{e.status !== "نشط" && e.status && `، ${e.status}`}</bdi></span>
                        </span>
                        <strong className={cn("shrink-0 tabular-nums", e.status === "ملغي" && "font-normal text-muted-foreground line-through")}>{money(e.amount)}</strong>
                      </button>
                      {e.sale && open === e.id && (
                        <div className="pb-3">
                          <Sale s={e.sale} busy={busy} act={act} />
                          {e.person && <button type="button" onClick={() => onPerson(e.person)} className={soft}>كل بيانات العميل</button>}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {byDay.size > max && <button type="button" onClick={() => setMax((n) => n + DAYS)} className={cn(soft, "w-full")}>أيام أقدم</button>}
        </>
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
          {!box && <Message href={whatsapp(s.phone ?? "", text, s.whatsapp ?? "")} text={text} label={s.paid ? "ابعت تأكيد" : "فكّره يدفع"} />}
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
