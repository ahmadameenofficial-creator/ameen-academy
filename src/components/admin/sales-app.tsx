"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { customers, isDue, left, renewals } from "@/lib/sales/customers";
import { cairoDay, type PersonEdit, type SaleRow, type SheetData, type SheetSub } from "@/lib/sales/shared";
import { BookFile, Install } from "./sales/extras";
import { History, Sale } from "./sales/history";
import { NewSale, type Start } from "./sales/new-sale";
import { main, soft } from "./sales/parts";
import { People } from "./sales/people";
import { Renewals } from "./sales/renewals";

type State = { setup: true } | { setup?: undefined; sales: SaleRow[]; book: boolean };
type Sheet = { state: "loading" | "failed" } | ({ state: "ready" } & SheetData);
type Tab = "new" | "renew" | "people" | "history";

const NO_SALES: SaleRow[] = [];
const NO_SUBS: SheetSub[] = [];

export function SalesApp({ initial }: { initial: State }) {
  const [state, setState] = useState(initial);
  const [sheet, setSheet] = useState<Sheet>({ state: "loading" });
  const [tab, setTab] = useState<Tab>("new");
  const [start, setStart] = useState<Start | null>(null);
  const [round, setRound] = useState(0); // رقم جديد = فورم فاضي
  const [saved, setSaved] = useState("");
  const [waiting, setWaiting] = useState(false); // «المبيعات» تفتح على اللي مستنيين
  const [person, setPerson] = useState(""); // العميل المفتوح للتعديل
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setup = !!state.setup;
  const sales = state.setup ? NO_SALES : state.sales;
  const subs = sheet.state === "ready" ? sheet.subs : NO_SUBS;
  const readAt = sheet.state === "ready" ? sheet.at : "";
  const all = useMemo(() => customers(subs, sales, readAt), [subs, sales, readAt]);
  const due = useMemo(() => renewals(all, cairoDay()), [all]);

  const post = useCallback(async (body: object) => {
    const res = await fetch("/api/admin/sales", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) setState(data);
    return { ok: !!res?.ok, data, error: data?.error ?? (res?.status === 401 ? "سجّل دخولك تاني" : "مفيش نت، أو الموقع مردش. البيانات لسه مكتوبة، جرّب تاني.") };
  }, []);

  const loadSheet = useCallback((quiet = false) => {
    if (!quiet) setSheet({ state: "loading" });
    fetch("/api/admin/sales?subs").then((r) => r.json()).then((d) => setSheet(d.subs ? { state: "ready", ...d } : { state: "failed" })).catch(() => !quiet && setSheet({ state: "failed" }));
  }, []);
  useEffect(() => { if (!setup) loadSheet(); }, [setup, loadSheet]);

  // طول ما فيه خطوة شغالة بنسأل السيرفر وصل لفين
  const active = sales.some((s) => Object.values(s.steps).some((x) => x.state === "todo" || x.state === "running"));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      fetch("/api/admin/sales").then((r) => (r.ok ? r.json() : null)).then((d) => d && setState(d)).catch(() => {});
    }, 2500);
    return () => clearInterval(t);
  }, [active]);

  async function act(body: object) {
    if (busy) return false;
    setBusy(true);
    const r = await post(body);
    setBusy(false);
    setError(r.ok ? "" : r.error);
    return r.ok;
  }
  async function savePerson(edit: PersonEdit) {
    const r = await post({ action: "edit", ...edit });
    if (r.ok && r.data?.sheet) setSheet({ state: "ready", ...r.data.sheet });
    else if (r.data?.stale) {
      // الفورم بيتفتح من جديد بالبيانات الجديدة، فالرسالة بتفضل فوق
      setError(r.error);
      loadSheet(true);
      window.scrollTo({ top: 0 });
    }
    return { ok: r.ok, stale: !!r.data?.stale, error: r.error, income: r.data?.income ?? "" };
  }
  function go(next: Tab) {
    setTab(next);
    setWaiting(false);
    setError("");
    setPerson("");
    // بيعة اتسجلت بعد آخر قراية: نقرا الشيت تاني من غير ما الشاشة تفضى
    if ((next === "people" || next === "history") && sheet.state === "ready" && sales.some((s) => s.updatedAt > sheet.at)) loadSheet(true);
  }
  function open(next: Start | null) {
    setStart(next);
    setRound((n) => n + 1);
    setSaved("");
    setError("");
    setTab("new");
    window.scrollTo({ top: 0 });
  }

  if (state.setup)
    return (
      <div className="rounded-3xl border border-border p-6">
        <p className="font-bold">أول تشغيل</p>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">هنضيف مكان جديد للمبيعات في قاعدة البيانات. بيانات الموقع الحالية مش هتتغير.</p>
        <button type="button" disabled={busy} onClick={() => act({ action: "setup" })} className={cn(main, "w-full bg-brand-500 text-white")}>جهّز التطبيق</button>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      </div>
    );

  const today = cairoDay();
  const dueNow = sales.filter((s) => isDue(s, today));
  const alerts = sales.filter((s) => isDue(s, today) || (left(s) > 0 && !s.dueOn) || Object.values(s.steps).some((x) => x.state === "failed")).length;
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "new", label: "بيع", count: 0 },
    { key: "people", label: "العملاء", count: 0 },
    { key: "renew", label: "تجديد", count: due.length },
    { key: "history", label: "المبيعات", count: alerts },
  ];
  const last = saved ? sales.find((s) => s.id === saved) : undefined;
  return (
    <div className="space-y-6">
      <div role="group" aria-label="العرض" className="flex gap-1 rounded-2xl bg-muted p-1">
        {tabs.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => go(t.key)}
            className={cn("inline-flex min-h-11 flex-auto items-center justify-center gap-1 rounded-xl px-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === t.key ? "bg-background font-bold shadow-sm" : "text-muted-foreground")}>
            {t.label}{t.count > 0 && <span className="rounded-full bg-brand-50 px-1.5 text-xs font-bold tabular-nums text-brand-800">{t.count}</span>}
          </button>
        ))}
      </div>
      {sheet.state === "ready" && sheet.test && <p className="rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">وضع التجربة: بيكتب في نسخة من الشيت، بس الإيميل بيوصل للعميل فعلاً.</p>}
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}

      {/* الفورم بيفضل مكتوب لو راح لتاب تاني ورجع */}
      <div hidden={tab !== "new"} className="space-y-6">
        <Install />
        {dueNow.length > 0 && (
          <button type="button" onClick={() => { setWaiting(true); setTab("history"); window.scrollTo({ top: 0 }); }} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-start text-sm font-semibold text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span>ميعاد دفعهم جه: {dueNow.length}</span><span className="underline">شوفهم</span>
          </button>
        )}
        {last ? (
          <section>
            <h2 role="status" className="text-xl font-bold">{last.paid ? "اتحفظت، والباقي بيكمّل لوحده" : last.received > 0 ? "اتسجّل اللي دفعه، ومستني الباقي" : "اتحفظت، ومستنية الدفع"}</h2>
            <Sale s={last} busy={busy} act={act} />
            <div className="mt-4 grid gap-2">
              <button type="button" onClick={() => open(null)} className={cn(main, "bg-brand-500 text-white")}>بيعة جديدة</button>
              <button type="button" onClick={() => open({ customer: { email: last.email, phone: last.phone ?? "", user: last.whatsapp ?? "" } })} className={cn(main, "bg-brand-50 text-brand-800")}>خدمة تانية لنفس العميل</button>
            </div>
          </section>
        ) : (
          <NewSale key={round} start={start} sales={sales} subs={subs} all={all} bookReady={state.book} post={post} busyAct={busy} act={act} onEdit={sheet.state === "ready" && sheet.clients ? (email) => { go("people"); setPerson(email); window.scrollTo({ top: 0 }); } : undefined} onSaved={(id) => { setSaved(id); window.scrollTo({ top: 0 }); }} />
        )}
      </div>
      {(tab === "renew" || tab === "people") && (sheet.state === "ready" ? (tab === "people" ? <People sheet={sheet} sales={sales} open={person} onOpen={setPerson} onSave={savePerson} onSales={() => { go("history"); window.scrollTo({ top: 0 }); }} /> : <Renewals list={due} onRenew={(r) => open({ customer: r.customer, period: r })} />) : (
        <div className="py-6 text-center text-muted-foreground" role="status">
          {sheet.state === "loading" ? "بقرا شيت الاشتراكات..." : <><p className="mb-3">مقدرتش أقرا شيت الاشتراكات.</p><button type="button" onClick={() => loadSheet()} className={soft}>جرّب تاني</button></>}
        </div>
      ))}
      {tab === "history" && (
        <div className="space-y-8">
          <History key={String(waiting)} first={waiting ? "مستنية الدفع" : undefined} sales={sales} sheet={sheet.state === "ready" ? sheet : null} busy={busy} act={act}
            note={sheet.state === "loading" ? "بجيب البيعات القديمة من الشيت..." : sheet.state === "failed" ? "مقدرتش أقرا الشيت، فاللي ظاهر بيعات التطبيق بس." : ""}
            onPerson={(key) => { go("people"); setPerson(key); window.scrollTo({ top: 0 }); }} />
          <BookFile ready={state.book} onDone={() => setState((x) => (x.setup ? x : { ...x, book: true }))} />
        </div>
      )}
    </div>
  );
}
