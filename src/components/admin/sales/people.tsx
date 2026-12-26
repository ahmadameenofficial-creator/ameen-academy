"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconArrowRight, IconBrandWhatsapp, IconChevronLeft, IconLoader2 } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { left, dial, handle, people, reachError, searchPeople, whatsapp, type Person } from "@/lib/sales/customers";
import { addMonths, BUNDLE, cairoDay, METHODS, packInfo, packOf, TERMS, type ClientSet, type PersonEdit, type SaleRow, type SheetData, type SheetSub, type SubSet } from "@/lib/sales/shared";
import { Choices, day, field, Label, main, money, piastres, Reach, soft, Tick } from "./parts";

const PAGE = 30;
const PACKS = [BUNDLE, "كتاب", ...["كانفا", "GPT", "CapCut"].flatMap((p) => TERMS.map((t) => packOf(p, t.label)))];
const SUB_STATUS = ["نشط", "مستني دفع", "منتهي", "ملغي"];
const CLIENT_STATUS = ["مهتم", "مهتم جدًا", "مشترك", "ملغي"];
/** الموجود في الشيت بيفضل اختيار حتى لو مش في القايمة */
const withNow = (list: readonly string[], now: string) => (now && !list.includes(now) ? [now, ...list] : [...list]);

type Save = (edit: PersonEdit) => Promise<{ ok: boolean; stale: boolean; error: string; income: string }>;
interface Props { sheet: SheetData; sales: SaleRow[]; open: string; onOpen: (key: string) => void; onSave: Save; onSales: () => void }

/** اسم الخدمة لوحده، عشان «GPT - شهر» ميتقلبش وسط العربي */
function about(p: Person, today: string): [string, string] {
  const s = p.subs.find((x) => x.status !== "ملغي");
  if (!s) return ["", p.subs.length ? "ملغي" : p.status || "من غير اشتراك"];
  if (s.status === "مستني دفع") return [s.pack, "، مستني دفع"];
  return [s.pack, s.end && `، ${s.end < today ? "خلص" : "لحد"} ${day(s.end)}`];
}

export function People({ sheet, sales, open, onOpen, onSave, onSales }: Props) {
  const [q, setQ] = useState("");
  const [max, setMax] = useState(PAGE);
  const [note, setNote] = useState("");
  const list = useMemo(() => people(sheet), [sheet]);
  const found = useMemo(() => searchPeople(list, q), [list, q]);
  const today = cairoDay();
  const person = open ? list.find((p) => p.key === open) : undefined;
  const top = useRef(0);

  if (person)
    return (
      <Edit key={[person.key, ...[...person.clients, ...person.subs].map((x) => x.k)].join("|")} person={person} list={list} sales={sales} onSales={onSales} onSave={onSave}
        onBack={() => { onOpen(""); requestAnimationFrame(() => window.scrollTo({ top: top.current })); }}
        onDone={(key, income) => { setNote(income === "none" ? "اتحفظ في شيت الاشتراكات. ملقتش صف دخل بنفس المبلغ واليوم، فشيت المصاريف متغيّرش." : income === "done" ? "اتحفظ في شيت الاشتراكات، واتعدّل في الدخل كمان." : "اتحفظ في الشيت."); onOpen(""); window.scrollTo({ top: 0 }); }} />
    );
  return (
    <section className="space-y-4">
      {note && <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{note}</p>}
      <input type="search" aria-label="دوّر على عميل" placeholder="دوّر بالاسم أو الموبايل أو الإيميل" autoComplete="off" className={field} value={q} onChange={(e) => { setQ(e.target.value); setMax(PAGE); setNote(""); }} />
      <p className="text-sm text-muted-foreground">{found.length === list.length ? `كل العملاء: ${list.length}` : `لقيت ${found.length} من ${list.length}`}</p>
      {found.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {found.slice(0, max).map((p) => {
            const [pack, rest] = about(p, today);
            return (
            <li key={p.key}>
              <button type="button" onClick={() => { top.current = window.scrollY; setNote(""); onOpen(p.key); window.scrollTo({ top: 0 }); }} className="flex min-h-16 w-full items-center justify-between gap-3 py-3 text-start hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0">
                  <span className="block truncate font-semibold"><bdi>{p.name || p.email || p.phone || p.user}</bdi></span>
                  <span className="block truncate text-sm text-muted-foreground"><bdi dir="rtl">{pack && <bdi>{pack}</bdi>}{rest}</bdi></span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700">عدّل<IconChevronLeft size={16} aria-hidden /></span>
              </button>
            </li>
            );
          })}
        </ul>
      )}
      {found.length === 0 && <p className="py-6 text-center text-muted-foreground">مفيش عميل بالبيانات دي.</p>}
      {found.length > max && <button type="button" onClick={() => setMax((n) => n + PAGE)} className={cn(soft, "w-full")}>اعرض كمان</button>}
    </section>
  );
}

type RowForm = { pack: string; a: string; on: string; end: string; w: string; status: string; note: string };
const toForm = (s: SheetSub): RowForm => ({ pack: s.pack, a: String(s.a / 100), on: s.on, end: s.end, w: s.w ?? "", status: s.status, note: s.note ?? "" });
const NAMES: Record<string, string> = { name: "الاسم", phone: "الموبايل", user: "يوزر واتساب", email: "الإيميل", status: "الحالة", note: "الملاحظات", pack: "الخدمة", a: "المبلغ", on: "بداية الاشتراك", end: "نهاية الاشتراك", w: "طريقة الدفع" };

function Edit({ person, list, sales, onSave, onBack, onDone, onSales }: { person: Person; list: Person[]; sales: SaleRow[]; onSave: Save; onBack: () => void; onDone: (key: string, income: string) => void; onSales: () => void }) {
  const was = useMemo(() => ({ name: person.name, phone: person.phone, user: person.user, email: person.email, status: person.status, note: person.note }), [person]);
  const [form, setForm] = useState(was);
  const old = useMemo(() => person.subs.map(toForm), [person]);
  const [rows, setRows] = useState(old);
  const [income, setIncome] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [leave, setLeave] = useState(false);
  const id = useRef("");
  const hasRow = person.clients.length > 0;

  // نفس الرقم طول ما البيانات متغيرتش، فإعادة المحاولة مبتكتبش مرتين
  function touch() { id.current = ""; setError(""); setLeave(false); }
  const set = (k: keyof typeof was) => (e: { target: { value: string } }) => { setForm((f) => ({ ...f, [k]: e.target.value })); touch(); };
  function setRow(i: number, next: Partial<RowForm>) {
    setRows((all) => all.map((r, n) => {
      if (n !== i) return r;
      const out = { ...r, ...next };
      // النهاية بتتحسب لوحدها لو كانت ماشية مع البداية والمدة، وغير كده بتفضل زي ما هو كاتبها
      const months = (pack: string) => packInfo(pack)?.months ?? 0;
      const follows = r.on && months(r.pack) > 0 && r.end === addMonths(r.on, months(r.pack));
      if ((next.pack !== undefined || next.on) && follows && out.on) out.end = months(out.pack) ? addMonths(out.on, months(out.pack)) : "";
      return out;
    }));
    touch();
  }

  const email = form.email.trim().toLowerCase();
  const clean = { ...form, email, name: form.name.trim(), phone: form.phone.trim(), user: form.user.trim(), note: form.note.trim() };
  const contact = (Object.keys(clean) as (keyof typeof clean)[]).filter((k) => clean[k] !== was[k]);
  const changed = rows.map((r, i) => (Object.keys(r) as (keyof RowForm)[]).filter((k) => (k === "a" ? piastres(r.a) !== person.subs[i].a || !r.a.trim() : r[k].trim() !== old[i][k])));
  const money_ = changed.some((c, i) => old[i].status !== "مستني دفع" && c.some((k) => ["a", "w", "on"].includes(k)));
  const dirty = contact.length > 0 || changed.some((c) => c.length > 0);
  const taken = email !== was.email && list.some((p) => p !== person && p.email === email);
  const show = (k: string, v: string) => (k === "a" ? `${v} جنيه` : (k === "on" || k === "end") && v ? day(v) : v) || "فاضي";
  const lines = [
    ...contact.map((k) => `${NAMES[k]}: ${show(k, was[k])} بقى ${show(k, clean[k])}`),
    ...changed.flatMap((c, i) => c.map((k) => `${NAMES[k]}: ${show(k, old[i][k])} بقى ${show(k, rows[i][k].trim())}`)),
  ];
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);

  // تاريخه معاك: الملغي مش محسوب
  const bought = person.subs.filter((s) => s.status !== "ملغي" && s.a > 0);
  const since = bought.map((s) => s.on).filter(Boolean).sort()[0];

  async function save() {
    if (busy || !dirty) return;
    if (email ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) : was.email) return setError("اكتب الإيميل صح");
    const reach = reachError(clean.phone, clean.user, was);
    if (reach) return setError(reach);
    for (const [i, r] of rows.entries()) {
      if (!changed[i].length) continue;
      if (changed[i].includes("a") && !piastres(r.a) && r.a.trim() !== "0") return setError("اكتب المبلغ بالأرقام");
      if (changed[i].includes("on") && !r.on) return setError("اختار يوم بداية الاشتراك");
      if (r.end && r.on && r.end < r.on) return setError("نهاية الاشتراك قبل بدايته");
    }
    const shared = Object.fromEntries((["email", "phone", "user"] as const).filter((k) => contact.includes(k)).map((k) => [k, clean[k]]));
    const own = Object.fromEntries((["name", "status", "note"] as const).filter((k) => contact.includes(k)).map((k) => [k, clean[k]])) as ClientSet;
    const forClient = { ...shared, ...own };
    id.current ||= crypto.randomUUID();
    setBusy(true);
    setError("");
    const r = await onSave({
      id: id.current,
      email: person.email,
      contact: shared,
      clients: contact.length ? person.clients.map((c) => ({ r: c.r, k: c.k, set: forClient })) : [],
      subs: person.subs.flatMap((s, i) => {
        const mine: SubSet = { ...shared };
        for (const k of changed[i]) if (k === "a") mine.a = piastres(rows[i].a); else mine[k] = rows[i][k].trim();
        const paid = changed[i].some((k) => ["a", "w", "on"].includes(k)) && old[i].status !== "مستني دفع";
        return Object.keys(mine).length ? [{ r: s.r!, k: s.k!, set: mine, income: income && paid, was: { pack: s.pack, a: s.a, on: s.on } }] : [];
      }),
      // الاسم مكانه «العملاء» بس، فاللي ملوش صف هناك بيتضاف
      add: !hasRow && Object.keys(own).length ? { name: clean.name, phone: clean.phone, user: clean.user, email, status: clean.status || "مشترك", note: clean.note } : null,
      summary: lines.join("، ").slice(0, 900),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone(email || person.key, r.income);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate className="space-y-8">
      <div>
        <button type="button" disabled={busy} onClick={() => (dirty && !leave ? setLeave(true) : onBack())} className={cn(soft, "mb-4")}><IconArrowRight size={17} aria-hidden />{leave ? "ارجع من غير حفظ" : "كل العملاء"}</button>
        <h2 className="break-words text-xl font-bold"><bdi>{was.name || was.email || was.phone || was.user}</bdi></h2>
        {bought.length > 0 && <p className="mt-1 text-sm text-muted-foreground">اشترى {bought.length === 1 ? "مرة واحدة" : bought.length === 2 ? "مرتين" : `${bought.length} ${bought.length < 11 ? "مرات" : "مرة"}`}، ودفع {money(bought.reduce((n, s) => n + s.a, 0))} جنيه{since && `. ${bought.length === 1 ? "يوم" : "أول مرة"} ${day(since)}`}</p>}
        {(dial(was.phone) || handle(was.user)) && <a href={whatsapp(was.phone, "", was.user)} target="_blank" rel="noopener noreferrer" className={cn(soft, "mt-3")}><IconBrandWhatsapp size={18} aria-hidden />كلّمه</a>}
      </div>

      <div className="space-y-3">
        <Reach phone={form.phone} user={form.user} onPhone={(phone) => { setForm((f) => ({ ...f, phone })); touch(); }} onUser={(user) => { setForm((f) => ({ ...f, user })); touch(); }} />
        <Label text="الإيميل"><input type="email" inputMode="email" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} className={field} value={form.email} onChange={set("email")} /></Label>
        {taken && <p className="text-sm font-semibold text-amber-800">الإيميل ده لعميل تاني عندك. لو حفظت، الاتنين هيبقوا عميل واحد.</p>}
        {hasRow && <Choices title="حالة العميل" options={withNow(CLIENT_STATUS, was.status)} value={form.status} onPick={(v) => { setForm((f) => ({ ...f, status: v })); touch(); }} />}
        <Label text="الاسم (لو عندك)"><input autoComplete="off" maxLength={80} className={field} value={form.name} onChange={set("name")} /></Label>
        {hasRow && <Label text="ملاحظات عن العميل"><input autoComplete="off" maxLength={300} className={field} value={form.note} onChange={set("note")} /></Label>}
      </div>

      {rows.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-lg font-bold">{rows.length === 1 ? "الاشتراك" : "الاشتراكات"}</h3>
          {person.subs.map((s, i) => {
            const r = rows[i];
            const mine = sales.filter((x) => x.email === person.email && x.pack === s.pack);
            const owes = mine.find((x) => left(x) > 0);
            const inParts = mine.some((x) => x.paid && x.parts > 1 && x.amount === s.a);
            const months = packInfo(r.pack)?.months ?? 0;
            return (
              <details key={s.r} open={rows.length === 1} className="rounded-2xl border border-border px-4 [&[open]]:pb-4">
                <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0"><strong className="block truncate"><bdi>{s.pack}</bdi></strong><span className="text-muted-foreground">{s.status}{s.on && `، من ${day(s.on)}`}</span></span>
                  <strong className="shrink-0 tabular-nums">{money(s.a)} جنيه</strong>
                </summary>
                <div className="space-y-4 pt-2">
                  {owes ? (
                    <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
                      <p className="mb-2 font-semibold">لسه باقي عليها {money(left(owes))} جنيه، فالدفع والتواريخ بتتعدل من «المبيعات».</p>
                      <button type="button" onClick={onSales} className={soft}>افتح المبيعات</button>
                    </div>
                  ) : (
                    <>
                      <Label text="الخدمة">
                        <select className={field} value={r.pack} onChange={(e) => setRow(i, { pack: e.target.value })}>{withNow(PACKS, s.pack).map((p) => <option key={p}>{p}</option>)}</select>
                      </Label>
                      <Label text="المبلغ بالجنيه"><input inputMode="decimal" dir="ltr" autoComplete="off" maxLength={10} disabled={inParts} className={cn(field, "font-bold disabled:opacity-60")} value={r.a} onChange={(e) => setRow(i, { a: e.target.value })} /></Label>
                      {inParts ? <p className="text-sm text-muted-foreground">اتدفعت على أجزاء، فالمبلغ مبيتعدلش من هنا.</p> : <Choices title="طريقة الدفع" options={withNow(METHODS, s.w ?? "")} value={r.w} onPick={(v) => setRow(i, { w: v })} />}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Label text="بداية الاشتراك"><input type="date" className={field} value={r.on} onChange={(e) => setRow(i, { on: e.target.value })} /></Label>
                        <Label text="نهاية الاشتراك"><input type="date" className={field} value={r.end} onChange={(e) => setRow(i, { end: e.target.value })} /></Label>
                      </div>
                      {months > 0 && r.on && r.end !== addMonths(r.on, months) && <button type="button" onClick={() => setRow(i, { end: addMonths(r.on, months) })} className={soft}>خلّي النهاية {day(addMonths(r.on, months))}</button>}
                      <Choices title="حالة الاشتراك" options={withNow(SUB_STATUS, s.status)} value={r.status} onPick={(v) => setRow(i, { status: v })} />
                    </>
                  )}
                  <Label text="ملاحظات"><input autoComplete="off" maxLength={300} className={field} value={r.note} onChange={(e) => setRow(i, { note: e.target.value })} /></Label>
                </div>
              </details>
            );
          })}
        </section>
      )}

      <div data-save-bar className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 space-y-2 border-t border-border bg-background px-4 py-3 lg:bottom-0">
        <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">{error}</p>
        {leave && <p role="status" className="text-sm font-semibold">فيه تعديل متحفظش.</p>}
        {!error && !leave && lines.length > 0 && <p className="line-clamp-2 break-words text-sm text-muted-foreground"><bdi>{lines[0]}</bdi>{lines.length > 1 && `، و${lines.length === 2 ? "تعديل كمان" : `${lines.length - 1} تعديلات كمان`}`}</p>}
        {money_ && <Tick label="عدّل الدخل في شيت المصاريف كمان" on={income} onChange={(v) => { setIncome(v); touch(); }} />}
        <button type="submit" disabled={busy || !dirty} className={cn(main, "w-full bg-brand-500 text-white")}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}{busy ? "بيتسجل في الشيت..." : "احفظ في الشيت"}</button>
      </div>
    </form>
  );
}
