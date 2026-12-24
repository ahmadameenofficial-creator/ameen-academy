"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconAlertTriangle, IconBook, IconCheck, IconClock, IconDownload, IconLoader2, IconRefresh, IconSchool, IconTable, type Icon } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { MAIN_PACKS, METHODS, PACKS, SERVICES, TERMS, type SaleRow, type Step } from "@/lib/sales/shared";

type State = { setup: true } | { setup?: undefined; sales: SaleRow[]; book: boolean };
interface InstallEvent extends Event { prompt: () => Promise<unknown> }

const PART = 3 * 1024 * 1024;
const PREFS = "ameen.sale";
const empty = { email: "", phone: "", whatsapp: "", notes: "", amount: "" };

/** يقبل الأرقام العربي: ٣٠٠ أو 300.5، ويرجّع قرش */
function piastres(text: string) {
  const s = text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s,٬]/g, "").replace("٫", ".");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : 0;
}
const money = (v: number) => (v / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const when = (iso: string) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const day = (d: string) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", dateStyle: "medium" }).format(new Date(d));

const field = "h-12 w-full rounded-2xl border border-border bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";
const main = "inline-flex min-h-[3.25rem] items-center justify-center gap-2 rounded-full px-6 py-3.5 text-base font-bold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50";

export function SalesApp({ initial }: { initial: State }) {
  const [state, setState] = useState(initial);
  const [form, setForm] = useState(empty);
  const [pack, setPack] = useState("");
  const [method, setMethod] = useState("");
  const [book, setBook] = useState(false);
  const [course, setCourse] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState<{ paid: boolean; text: string } | null>(null);
  const id = useRef("");
  const sending = useRef(false);
  const sales = state.setup ? [] : state.sales;

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}");
      const known = PACKS.find((x) => x.name === p.pack);
      if (known) { setPack(known.name); setBook(known.book); setCourse(known.course); }
      if (METHODS.includes(p.method)) setMethod(p.method);
    } catch { /* أول مرة */ }
  }, []);

  const post = useCallback(async (body: object) => {
    const res = await fetch("/api/admin/sales", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) setState(data);
    return { ok: !!res?.ok, data, error: data?.error ?? (res?.status === 401 ? "سجّل دخولك تاني" : "مفيش نت، أو الموقع مردش. البيانات لسه مكتوبة، جرّب تاني.") };
  }, []);

  // طول ما فيه خطوة شغالة بنسأل السيرفر وصل لفين
  const active = sales.some((s) => Object.values(s.steps).some((x) => x.state === "todo" || x.state === "running"));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      fetch("/api/admin/sales").then((r) => (r.ok ? r.json() : null)).then((d) => d && setState(d)).catch(() => {});
    }, 2500);
    return () => clearInterval(t);
  }, [active]);

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => { setForm((f) => ({ ...f, [k]: e.target.value })); setError(""); };

  const service = SERVICES.find((s) => pack.startsWith(s)) ?? "";
  function pick(name: string) {
    setPack(name);
    const known = PACKS.find((p) => p.name === name);
    setBook(!!known?.book);
    setCourse(!!known?.course);
    setError("");
  }

  function fillKnown() {
    const old = sales.find((s) => s.email === form.email.trim().toLowerCase());
    if (old) setForm((f) => ({ ...f, phone: f.phone || old.phone || "", whatsapp: f.whatsapp || old.whatsapp || "" }));
  }

  async function save(paid: boolean, confirmed = false) {
    if (sending.current) return;
    const email = form.email.trim().toLowerCase();
    const amount = piastres(form.amount);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError("اكتب إيميل العميل صح");
    if (!pack) return setError("اختار الباقة");
    if (pack === service) return setError("اختار المدة");
    if (!amount) return setError("اكتب المبلغ بالأرقام");
    if (!method) return setError("اختار طريقة الدفع");
    if (paid && book && !state.setup && !state.book) return setError("ارفع ملف الكتاب الأول من تحت، أو اقفل «ابعت الكتاب»");
    sending.current = true;
    setBusy(true);
    setError("");
    setNote("");
    // نفس الرقم لحد ما البيعة تتحفظ، فالدوسة المكررة مبتعملش بيعة تانية
    id.current ||= crypto.randomUUID();
    const r = await post({ action: "create", id: id.current, email, phone: form.phone, whatsapp: form.whatsapp, notes: form.notes, pack, amount, method, book, course, paid, confirmed });
    sending.current = false;
    setBusy(false);
    if (r.data?.recent) return setAsk({ paid, text: `الإيميل ده متسجل له «${r.data.recent.pack}» بـ ${money(r.data.recent.amount)} جنيه في آخر 24 ساعة. تسجّل بيعة تانية؟` });
    if (!r.ok) return setError(r.error);
    id.current = "";
    setAsk(null);
    setForm(empty);
    setBook(!!PACKS.find((p) => p.name === pack)?.book);
    setCourse(!!PACKS.find((p) => p.name === pack)?.course);
    setNote(paid ? "اتحفظت، والباقي شغال لوحده." : "اتحفظت، ومستنية الدفع.");
    try { localStorage.setItem(PREFS, JSON.stringify({ pack, method })); } catch { /* عادي */ }
  }

  async function act(body: object) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    const r = await post(body);
    sending.current = false;
    setBusy(false);
    setNote("");
    setError(r.ok ? "" : r.error);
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

  return (
    <div className="space-y-8">
      <Install />
      <form onSubmit={(e) => { e.preventDefault(); void save(true); }} noValidate className="space-y-5">
        <Label text="إيميل العميل"><input type="email" inputMode="email" dir="ltr" autoComplete="off" autoCapitalize="none" className={field} value={form.email} onChange={set("email")} onBlur={fillKnown} /></Label>
        <Choices title="الباقة" options={[...MAIN_PACKS.map((p) => p.name), ...SERVICES]} value={service || pack} onPick={pick} />
        {service && <Choices title={`مدة ${service}`} options={TERMS.map((t) => t.label)} value={pack.slice(service.length + 3)} onPick={(t) => pick(`${service} - ${t}`)} />}
        <Label text="المبلغ بالجنيه"><input inputMode="decimal" dir="ltr" autoComplete="off" className={cn(field, "h-14 text-2xl font-bold")} value={form.amount} onChange={set("amount")} /></Label>
        <Choices title="طريقة الدفع" options={METHODS} value={method} onPick={(v) => { setMethod(v); setError(""); }} />
        <div className="divide-y divide-border rounded-2xl border border-border px-4">
          <Toggle label="ابعت الكتاب" on={book} onChange={setBook} />
          <Toggle label="ابعت الكورس" on={course} onChange={setCourse} />
        </div>
        <details className="rounded-2xl border border-border px-4 [&[open]]:pb-4">
          <summary className="flex min-h-12 cursor-pointer items-center text-sm font-semibold">تفاصيل أكتر</summary>
          <div className="space-y-4">
            <Label text="الموبايل"><input type="tel" dir="ltr" autoComplete="off" maxLength={30} className={field} value={form.phone} onChange={set("phone")} /></Label>
            <Label text="يوزر واتساب"><input dir="ltr" autoComplete="off" autoCapitalize="none" maxLength={80} className={field} value={form.whatsapp} onChange={set("whatsapp")} /></Label>
            <Label text="ملاحظات"><input autoComplete="off" maxLength={300} className={field} value={form.notes} onChange={set("notes")} /></Label>
          </div>
        </details>
        <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">{error}</p>
        <p role="status" className="text-sm font-semibold text-emerald-700 empty:hidden">{note}</p>
        {ask ? (
          <div className="rounded-3xl bg-amber-50 p-5 text-amber-950">
            <p className="mb-4 text-sm font-semibold">{ask.text}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => save(ask.paid, true)} className={cn(main, "bg-foreground text-background")}>سجّلها</button>
              <button type="button" disabled={busy} onClick={() => { setAsk(null); id.current = ""; }} className={cn(main, "bg-white")}>لأ</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[1.6fr_1fr] gap-2">
            <button type="submit" disabled={busy} className={cn(main, "bg-brand-500 text-white")}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}تم الدفع</button>
            <button type="button" disabled={busy} onClick={() => save(false)} className={cn(main, "bg-brand-50 px-3 text-brand-800")}>مستني الدفع</button>
          </div>
        )}
      </form>

      <section>
        <h2 className="mb-2 text-lg font-bold">آخر المبيعات</h2>
        {sales.length === 0 ? <p className="text-sm text-muted-foreground">أول بيعة هتظهر هنا.</p> : (
          <ul className="divide-y divide-border border-y border-border">
            {sales.map((s) => <Sale key={s.id} s={s} busy={busy} act={act} />)}
          </ul>
        )}
      </section>
      <BookFile ready={state.book} onDone={() => setState((x) => (x.setup ? x : { ...x, book: true }))} />
    </div>
  );
}

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-semibold">{text}</span>{children}</label>;
}

function Choices({ title, options, value, onPick }: { title: string; options: readonly string[]; value: string; onPick: (v: string) => void }) {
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

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-14 w-full items-center justify-between text-start font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {label}
      <span aria-hidden className={cn("flex h-7 w-12 items-center rounded-full p-0.5 transition-colors", on ? "justify-end bg-brand-500" : "justify-start bg-border")}><span className="size-6 rounded-full bg-white shadow" /></span>
    </button>
  );
}

function Sale({ s, busy, act }: { s: SaleRow; busy: boolean; act: (body: object) => void }) {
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
    <li className="py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold" dir="ltr" style={{ textAlign: "right" }}>{s.email}</p>
          <p className="text-sm text-muted-foreground">{s.pack}، {s.method}{!s.paid && <strong className="text-amber-800">، مستنية الدفع</strong>}</p>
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
      {!s.paid && <button type="button" disabled={busy} onClick={() => act({ action: "pay", id: s.id })} className={cn(main, "mt-3 w-full bg-brand-500 text-white")}>تم الدفع</button>}
    </li>
  );
}

function BookFile({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    const parts = Math.ceil(file.size / PART);
    let version = "";
    let problem = "";
    for (let i = 0; i < parts && !problem; i++) {
      setText(`بيترفع ${Math.round((i / parts) * 100)}%`);
      const q = new URLSearchParams({ part: String(i), parts: String(parts), ...(version && { version }) });
      const res = await fetch(`/api/admin/sales/book?${q}`, { method: "PUT", body: file.slice(i * PART, (i + 1) * PART) }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!res?.ok) problem = data?.error ?? "الملف مترفعش. جرّب تاني.";
      else if (data.pages) { setText(`الكتاب جاهز: ${data.pages} صفحة`); onDone(); }
      else version = data.version;
    }
    if (problem) setText(problem);
    setBusy(false);
  }
  return (
    <section className="rounded-3xl border border-border p-5">
      <h2 className="font-bold">ملف الكتاب</h2>
      <p role="status" className="mb-3 mt-1 text-sm text-muted-foreground">{text || (ready ? "مرفوع. كل عميل بيوصله نسخة عليها إيميله." : "لسه مترفعش. ارفعه مرة واحدة PDF.")}</p>
      <label className={cn("inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border px-5 text-sm font-semibold focus-within:ring-2 focus-within:ring-ring", busy && "pointer-events-none opacity-50")}>
        {ready ? "غيّر الملف" : "ارفع الكتاب"}
        <input type="file" accept="application/pdf" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      </label>
    </section>
  );
}

function Install() {
  const [ios, setIos] = useState(false);
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return;
    setIos(/iPhone|iPad/.test(navigator.userAgent));
    // layout.tsx بيمسك الحدث لو حصل قبل ما الصفحة تجهز
    const take = () => setEvent((window as { __installEvent?: InstallEvent }).__installEvent ?? null);
    take();
    window.addEventListener("beforeinstallprompt", take);
    return () => window.removeEventListener("beforeinstallprompt", take);
  }, []);
  if (event)
    return (
      <button type="button" onClick={async () => { await event.prompt(); setEvent(null); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-50 text-sm font-semibold text-brand-800">
        <IconDownload size={18} aria-hidden /> نزّل «بيع جديد» على الموبايل
      </button>
    );
  return ios ? <p className="rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">عشان تنزّله: دوس مشاركة، وبعدها «إضافة إلى الشاشة الرئيسية».</p> : null;
}
