"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconClipboard, IconLoader2 } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { betterEmail, family, latest, left, match, owing, prices, reachError, readContact, waitingInSheet, type Customer, type Period } from "@/lib/sales/customers";
import { addMonths, BUNDLE, cairoDay, hasTerms, METHODS, ONCE, OTHER, packInfo, packOf, partsOf, PRODUCTS, TERMS, type SaleRow, type SheetSub } from "@/lib/sales/shared";
import { Sale } from "./history";
import { Choices, day, field, Label, main, money, piastres, Reach, soft, Tick } from "./parts";
import { DuePick, type Act } from "./payment";

const PREFS = "ameen.sale";
const FULL = "دفع كله", PART = "دفع جزء", LATER = "هيدفع بعدين";
const empty = { email: "", phone: "", whatsapp: "", notes: "", amount: "", now: "" };
/** بيانات بتيجي جاهزة من «جدّد» أو «خدمة تانية لنفس العميل» */
export interface Start { customer: Pick<Customer, "email" | "phone" | "user">; period?: Period }

interface Props {
  start: Start | null;
  sales: SaleRow[];
  subs: SheetSub[];
  all: Map<string, Customer>;
  bookReady: boolean;
  post: (body: object) => Promise<{ ok: boolean; data: { recent?: { pack: string; amount: number; left: number } } | null; error: string }>;
  busyAct: boolean;
  act: Act;
  onSaved: (id: string) => void;
  onEdit?: (email: string) => void;
}

export function NewSale({ start, sales, subs, all, bookReady, post, busyAct, act, onSaved, onEdit }: Props) {
  const again = start?.period && partsOf(start.period.pack);
  const [form, setForm] = useState({ ...empty, email: start?.customer.email ?? "", phone: start?.customer.phone ?? "", whatsapp: start?.customer.user ?? "" });
  const [product, setProduct] = useState("");
  const [custom, setCustom] = useState("");
  const [term, setTerm] = useState("");
  const [method, setMethod] = useState("");
  const [book, setBook] = useState(false);
  const [course, setCourse] = useState(false);
  const [pay, setPay] = useState(FULL);
  const [due, setDue] = useState("");
  const [early, setEarly] = useState(false);
  const [another, setAnother] = useState(""); // الإيميل اللي قال عليه «بيعة تانية»
  const [fromToday, setFromToday] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ask, setAsk] = useState("");
  const [typing, setTyping] = useState(false);
  const id = useRef("");
  const sending = useRef(false);

  useEffect(() => {
    let p: { method?: string; product?: string; term?: string } = {};
    try { p = JSON.parse(localStorage.getItem(PREFS) ?? "{}"); } catch { /* أول مرة */ }
    if (METHODS.some((m) => m === p.method)) setMethod(p.method!);
    if (again) {
      const name = start?.period?.product ?? "";
      const known = PRODUCTS.includes(name);
      setProduct(known ? name : OTHER);
      if (!known) setCustom(name);
      setTerm(TERMS.some((t) => t.label === again.term) ? again.term : name === "كانفا" ? "سنة" : "");
      // اللي بيجدد أخد هداياه قبل كده
    } else if (!start && p.product && PRODUCTS.includes(p.product) && p.product !== OTHER) choose(p.product, p.term);
    // بيتقرا مرة واحدة أول ما الفورم يفتح
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choose(name: string, t = term) {
    setProduct(name);
    setTerm(TERMS.some((x) => x.label === t) ? t! : "");
    const info = packInfo(packOf(name, "سنة"));
    setBook(!!info?.book);
    setCourse(!!info?.course);
    setFromToday(false);
    setError("");
  }

  const named = product === OTHER ? custom.trim() : product;
  const timed = !!product && hasTerms(named || OTHER);
  const pack = named && (!timed || term) ? packOf(named, term) : "";
  const info = pack ? packInfo(pack) : null;
  const email = form.email.trim().toLowerCase();
  const customer = all.get(email);
  const today = cairoDay();
  const live = customer ? latest(customer).filter((p) => p.end >= today) : [];
  const current = info?.months ? live.find((p) => p.product === family(pack)) : undefined;
  const begins = current && !fromToday ? current.end : "";
  const ends = info?.months ? addMonths(begins || today, info.months) : "";
  const amount = piastres(form.amount);
  const now = pay === FULL ? amount : pay === PART ? piastres(form.now) : 0;
  // اللي قال هيدفع بعدين: بنفتح بيعته هو، بدل ما تتكتب مرة تانية
  const open = useMemo(() => owing(sales).filter((s) => s.email === email), [sales, email]);
  const known = open.length > 0 && another !== email;
  const byHand = open.length ? undefined : waitingInSheet(subs, sales, email);
  const found = useMemo(() => (typing && !all.has(email) ? match(all, form.email) : []), [typing, all, email, form.email]);
  const used = useMemo(() => (pack ? prices(pack, subs, sales) : []), [pack, subs, sales]);
  // الخدمات اللي كتبها بنفسه قبل كده
  const mine = useMemo(() => [...new Set(sales.map((s) => partsOf(s.pack).product).filter((p) => !PRODUCTS.includes(p)))].slice(0, 4), [sales]);
  const fixed = betterEmail(email);

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => { setForm((f) => ({ ...f, [k]: e.target.value })); setError(""); };
  function fill(c: Pick<Customer, "email" | "phone" | "user">) {
    setForm((f) => ({ ...f, email: c.email, phone: c.phone || f.phone, whatsapp: c.user || f.whatsapp }));
    setTyping(false);
    setError("");
  }
  /** رسالة العميل كاملة: بناخد منها الإيميل والموبايل */
  function take(text: string) {
    const c = readContact(text);
    if (!c.email && !c.phone) return false;
    const known = all.get(c.email);
    fill({ email: c.email || form.email, phone: c.phone || known?.phone || "", user: known?.user ?? "" });
    return true;
  }
  async function paste() {
    const text = await navigator.clipboard?.readText().catch(() => null);
    if (text == null) return setError("الموبايل منع اللصق من الزرار. دوس مطوّل في خانة الإيميل واختار لصق.");
    if (!take(text)) setError("مفيش إيميل ولا رقم في اللي نسخته");
  }

  async function save(confirmed = false) {
    if (sending.current || known) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError("اكتب إيميل العميل صح");
    const reach = reachError(form.phone, form.whatsapp);
    if (reach) return setError(reach);
    if (!product) return setError("اختار بتبيع إيه");
    if (product === OTHER && custom.trim().length < 2) return setError("اكتب اسم الخدمة");
    if (timed && !term) return setError("اختار المدة");
    if (!info) return setError("اسم الخدمة مش مظبوط. اختارها من فوق لو موجودة.");
    if (!amount) return setError("اكتب المبلغ بالأرقام");
    if (pay === PART && !now) return setError("اكتب دفع كام دلوقتي");
    if (pay === PART && now >= amount) return setError("الجزء لازم يكون أقل من السعر كله");
    if (!method) return setError("اختار طريقة الدفع");
    if ((pay === FULL || early) && book && !bookReady) return setError("ارفع ملف الكتاب الأول من «المبيعات»، أو شيل علامة الكتاب");
    sending.current = true;
    setBusy(true);
    setError("");
    // نفس الرقم لحد ما البيعة تتحفظ، فالدوسة المكررة مبتعملش بيعة تانية
    id.current ||= crypto.randomUUID();
    const r = await post({ action: "create", id: id.current, email, phone: form.phone, whatsapp: form.whatsapp, notes: form.notes, pack, amount, method, book, course, start: begins, now, due: pay === FULL ? "" : due, early: pay !== FULL && early, confirmed });
    sending.current = false;
    setBusy(false);
    if (r.data?.recent) return setAsk(r.data.recent.left > 0 ? `الإيميل ده ليه «${r.data.recent.pack}» مفتوحة وباقي عليها ${money(r.data.recent.left)} جنيه. تسجّل بيعة تانية؟` : `الإيميل ده متسجل له «${r.data.recent.pack}» بـ ${money(r.data.recent.amount)} جنيه في آخر 24 ساعة. تسجّل بيعة تانية؟`);
    if (!r.ok) return setError(r.error);
    try { localStorage.setItem(PREFS, JSON.stringify({ product, term, method })); } catch { /* عادي */ }
    onSaved(id.current);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate className="space-y-6">
      <div className="space-y-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="sale-email" className="text-sm font-semibold">إيميل العميل</label>
            <button type="button" onClick={paste} className={cn(soft, "text-brand-700")}><IconClipboard size={17} aria-hidden />الصق رسالة العميل</button>
          </div>
          <input id="sale-email" type="email" inputMode="email" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} className={field} value={form.email}
            onChange={(e) => { set("email")(e); setTyping(true); }}
            onBlur={() => { const c = all.get(email); if (c) fill({ ...c, phone: form.phone || c.phone, user: form.whatsapp || c.user }); }}
            onPaste={(e) => { if (take(e.clipboardData.getData("text"))) e.preventDefault(); }} />
        </div>
        {found.length > 0 && (
          <ul aria-label="عملاء قدام" className="divide-y divide-border rounded-2xl border border-border px-4">
            {found.map((c) => (
              <li key={c.email}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => fill(c)} className="block min-h-12 w-full py-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="block truncate text-sm font-semibold" dir="ltr" style={{ textAlign: "right" }}>{c.email}</span>
                {owing(sales).some((s) => s.email === c.email) && <span className="block text-xs font-bold text-amber-800">عليه فلوس</span>}
                  {(c.name || c.phone) && <span className="block text-xs text-muted-foreground"><bdi>{c.name || c.phone}</bdi></span>}
              </button></li>
            ))}
          </ul>
        )}
        {fixed && <button type="button" onClick={() => setForm((f) => ({ ...f, email: fixed }))} className={cn(soft, "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100")}>تقصد <bdi>{fixed}</bdi>؟</button>}
        {customer && !known && <p className="text-sm text-muted-foreground">عميل قديم{customer.name && ` (${customer.name})`}{live.length > 0 ? `، عنده ${live.map((p) => `${p.product} لحد ${day(p.end)}`).join(" و")}.` : "، مفيش عنده اشتراك شغال."}{onEdit && <>{" "}<button type="button" onClick={() => onEdit(email)} className="-my-2 min-h-11 font-semibold text-brand-700 underline underline-offset-4">عدّل بياناته</button></>}</p>}
        {known && (
          <div className="rounded-2xl border border-amber-300 px-4 pt-4" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
            <p role="status" className="font-bold">ده متسجل عندك وباقي عليه {money(open.reduce((n, s) => n + left(s), 0))} جنيه</p>
            <div className="divide-y divide-border">{open.map((s) => <Sale key={s.id} s={s} busy={busyAct} act={act} onPaid={() => onSaved(s.id)} />)}</div>
            <button type="button" onClick={() => { setAnother(email); setError(""); }} className={cn(soft, "mb-4 w-full")}>لأ، دي بيعة تانية ليه</button>
          </div>
        )}
        {byHand && (
          <div role="status" className="space-y-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p><strong>مكتوب في الشيت «مستني دفع»</strong>{byHand.on && ` من ${day(byHand.on)}`}: {byHand.pack}. سجّل الدفع بنفس الباقة وهيكمّل على نفس الصف.</p>
            {pack !== byHand.pack && packInfo(byHand.pack) && <button type="button" onClick={() => { const p = partsOf(byHand.pack), listed = PRODUCTS.includes(p.product); choose(listed ? p.product : OTHER, p.term); if (!listed) { setCustom(p.product); setTerm(p.term); } }} className={soft}>اختار الباقة دي</button>}
          </div>
        )}
        <div hidden={known}><Reach phone={form.phone} user={form.whatsapp} onPhone={(phone) => { setForm((f) => ({ ...f, phone })); setError(""); }} onUser={(whatsapp) => { setForm((f) => ({ ...f, whatsapp })); setError(""); }} /></div>
      </div>

      <div hidden={known} className="space-y-4">
        <Choices title="بتبيع إيه؟" options={PRODUCTS} value={product} onPick={(p) => choose(p)} />
        {product === OTHER && (
          <div className="space-y-2">
            <Label text="اسم الخدمة"><input autoComplete="off" maxLength={40} className={field} value={custom} onChange={(e) => { setCustom(e.target.value); setError(""); }} /></Label>
            {mine.length > 0 && <div className="flex flex-wrap gap-2">{mine.map((m) => <button key={m} type="button" onClick={() => setCustom(m)} className={soft}><bdi>{m}</bdi></button>)}</div>}
          </div>
        )}
        {timed && <Choices title="المدة" options={[...TERMS.map((t) => t.label), ...(product === OTHER ? [ONCE] : [])]} value={term} onPick={(t) => { setTerm(t); setError(""); }} />}
        {current && (
          <Choices title={`عنده ${current.product} شغال. الجديد يبدأ امتى؟`} options={["بعد ما القديم يخلص", "من النهارده"]} value={fromToday ? "من النهارده" : "بعد ما القديم يخلص"} onPick={(v) => setFromToday(v === "من النهارده")} />
        )}
      </div>

      <div hidden={known} className="space-y-2">
        <Label text="السعر كله بالجنيه"><input inputMode="decimal" dir="ltr" autoComplete="off" maxLength={10} className={cn(field, "h-14 text-2xl font-bold")} value={form.amount} onChange={set("amount")} /></Label>
        {used.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">بعتها قبل كده بـ</span>
            {used.map((v) => <button key={v} type="button" aria-pressed={v === amount} onClick={() => { setForm((f) => ({ ...f, amount: String(v / 100) })); setError(""); }} className={cn(soft, "tabular-nums", v === amount && "border-brand-500 text-brand-700")}>{money(v)}</button>)}
          </div>
        )}
      </div>

      <div hidden={known} className="space-y-4">
        <Choices title="دفع؟" options={[FULL, PART, LATER]} value={pay} onPick={(v) => { setPay(v); setError(""); }} />
        {pay === PART && (
          <div className="space-y-1.5">
            <Label text="دفع كام دلوقتي؟"><input inputMode="decimal" dir="ltr" autoComplete="off" maxLength={10} className={cn(field, "text-xl font-bold")} value={form.now} onChange={set("now")} /></Label>
            {now > 0 && now < amount && <p className="text-sm font-semibold text-amber-800">الباقي {money(amount - now)} جنيه</p>}
          </div>
        )}
        {pay !== FULL && <DuePick title={pay === PART ? "هيدفع الباقي امتى؟" : "هيدفع امتى؟"} value={due} onChange={setDue} />}
        <Choices title={pay === LATER ? "هيدفع على إيه؟" : "طريقة الدفع"} options={METHODS} value={method} onPick={(v) => { setMethod(v); setError(""); }} />
        {pay !== FULL && <Choices title="الاشتراك يبدأ والهدايا تتبعت امتى؟" options={["لما يكمّل الفلوس", "من دلوقتي"]} value={early ? "من دلوقتي" : "لما يكمّل الفلوس"} onPick={(v) => setEarly(v === "من دلوقتي")} />}
      </div>

      <fieldset hidden={known}>
        <legend className="mb-1.5 text-sm font-semibold">يتبعتله بالإيميل</legend>
        <div className="flex flex-wrap gap-2"><Tick label="الكتاب" on={book} onChange={setBook} /><Tick label="الكورس المجاني" on={course} onChange={setCourse} /></div>
      </fieldset>

      <details hidden={known} className="rounded-2xl border border-border px-4 [&[open]]:pb-4">
        <summary className="flex min-h-12 cursor-pointer items-center text-sm font-semibold">تفاصيل أكتر</summary>
        <div className="space-y-4">
          <Label text="ملاحظات"><input autoComplete="off" maxLength={300} className={field} value={form.notes} onChange={set("notes")} /></Label>
        </div>
      </details>

      <div data-save-bar hidden={known} className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 space-y-2 border-t border-border bg-background px-4 py-3 lg:bottom-0">
        <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">{error}</p>
        {ask ? (
          <>
            <p className="text-sm font-semibold">{ask}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => save(true)} className={cn(main, "bg-foreground text-background")}>سجّلها</button>
              <button type="button" disabled={busy} onClick={() => { setAsk(""); id.current = ""; }} className={cn(main, "border border-border")}>لأ</button>
            </div>
          </>
        ) : (
          <>
            {!error && pack && <p className="truncate text-sm text-muted-foreground"><strong className="text-foreground">{product === "كانفا" || product === BUNDLE || !timed ? named : <bdi>{named}</bdi>}{timed && ` ${term}`}{amount > 0 && `، ${money(amount)} جنيه`}</strong>{pay === FULL || early ? ends && `، لحد ${day(ends)}` : amount > now && `، باقي ${money(amount - now)}`}</p>}
            <button type="submit" disabled={busy} className={cn(main, "w-full bg-brand-500 text-white")}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}{pay === FULL ? "تم الدفع" : pay === LATER ? "سجّلها، وهيدفع بعدين" : now > 0 ? `سجّل ${money(now)} جنيه` : "سجّل الجزء"}</button>
          </>
        )}
      </div>
    </form>
  );
}
