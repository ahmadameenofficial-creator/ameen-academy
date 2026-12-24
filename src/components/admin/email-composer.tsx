"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconPaperclip, IconPhoto, IconPlus, IconTrash, IconUsers, IconX } from "@tabler/icons-react";
import { upload } from "@vercel/blob/client";
import { Button } from "@/components/ui/button";
import { EMAIL_HEROES, fileSize, renderCampaignHtml, type CampaignContent, type EmailDesign, type EmailFile, type EmailItem } from "@/lib/campaign-email";
import { DIRECT_CHUNK, FILE_TYPES, MAX_FILES, MAX_FILE_BYTES, MAX_FILE_LABEL, PROTECTED_CHUNK, MAX_ITEMS, MAX_RECIPIENTS, MAX_TOTAL_BYTES, splitEmails } from "@/lib/campaign-limits";
import { BUILT_IN_TEMPLATES, unfinished, type EmailTemplate } from "@/lib/email-templates";
import { cn } from "@/lib/utils";

interface Stats {
  registered: number;
  recipients: number;
  unsubscribed: number;
  pending: number;
}
type Draft = Required<CampaignContent>;
type Audience = "all" | "emails";
type Direct = { sent: string[]; skipped: string[]; failed: string[] };

const DESIGNS: { id: EmailDesign; label: string }[] = [
  { id: "classic", label: "بصورة" },
  { id: "banner", label: "عنوان على بنفسجي" },
  { id: "letter", label: "رسالة شخصية" },
];

const toDraft = (c: CampaignContent): Draft => ({ design: "classic", hero: "", items: [], files: [], protect: false, ...c });
const EMPTY = toDraft({ subject: "", preview: "", body: "", buttonText: "", buttonUrl: "" });

async function request<T>(path = "", init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin/email${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حصلت مشكلة. جرّب تاني.");
  return data;
}
const post = <T,>(body: object, path = "") =>
  request<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** الملف بيترفع من المتصفح للتخزين على طول، عشان الملفات الكبيرة زي الكتاب */
async function uploadFile(file: File): Promise<EmailFile> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const contentType = FILE_TYPES[ext];
  if (!contentType) throw new Error("النوع ده مش مدعوم. استخدم PDF أو صورة أو ZIP أو Word أو PowerPoint أو Excel.");
  if (file.size > MAX_FILE_BYTES) throw new Error(`"${file.name}" أكبر من ${MAX_FILE_LABEL}.`);
  try {
    const blob = await upload(`email/${crypto.randomUUID()}.${ext}`, file, { access: "public", contentType, handleUploadUrl: "/api/admin/email/files" });
    return { name: file.name.slice(-150), url: blob.url, size: file.size };
  } catch {
    throw new Error("الملف مترفعش. جرّب تاني.");
  }
}

const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-500";

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-xl border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
        active ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200" : "border-border text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{title}</legend>
      {children}
    </fieldset>
  );
}

export function EmailComposer() {
  const [mail, setMail] = useState<Draft>(() => toDraft(BUILT_IN_TEMPLATES[0].content));
  const [base, setBase] = useState(mail); // آخر نسخة محفوظة، عشان نعرف لو فيه كلام هيضيع
  const [picked, setPicked] = useState(BUILT_IN_TEMPLATES[0].id);
  const [saved, setSaved] = useState<EmailTemplate[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [audience, setAudience] = useState<Audience>("emails");
  const [list, setList] = useState<string[]>([]);
  const [typing, setTyping] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [groups, setGroups] = useState<{ label: string; items: EmailItem[] }[] | null>(null);
  const [showContent, setShowContent] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const requestId = useRef("");
  const fileInput = useRef<HTMLInputElement>(null);
  const heroInput = useRef<HTMLInputElement>(null);
  const toInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    request<Stats>().then(setStats).catch((e: Error) => setMessage({ text: e.message, error: true }));
    request<{ templates: EmailTemplate[] }>("/templates").then((r) => setSaved(r.templates)).catch(() => {});
  }, []);

  const emails = useMemo(() => splitEmails([...list, typing].join(" ")), [list, typing]);
  const html = useMemo(() => renderCampaignHtml(mail, audience === "all" ? "#" : null, audience === "all"), [mail, audience]);

  /** أي تعديل = رسالة جديدة، فزرار الإرسال يرجع يشتغل */
  const changed = () => {
    setSent(false);
    requestId.current = "";
  };
  /** بيحوّل المكتوب لإيميلات منفصلة جوه الخانة */
  const commit = (text: string) => {
    changed();
    const { valid, invalid } = splitEmails(text);
    setList((l) => [...new Set([...l, ...valid, ...invalid])]);
    setTyping("");
  };
  const update = (patch: Partial<Draft>) => {
    changed();
    setMail((m) => ({ ...m, ...patch }));
  };
  const field = (key: "subject" | "preview" | "body" | "buttonText" | "buttonUrl") => ({
    value: mail[key],
    onChange: (e: { target: { value: string } }) => update({ [key]: e.target.value }),
  });

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  function load(id: string, content: CampaignContent, name = "") {
    if (mail !== base && !window.confirm("الكلام اللي كتبته هيتبدّل بالقالب ده. تكمّل؟")) return;
    const next = toDraft(content);
    changed();
    setMail(next);
    setBase(next);
    setPicked(id);
    setTemplateName(name);
    setMessage(null);
  }

  const saveTemplate = () => {
    const name = templateName.trim();
    if (saved.some((t) => t.name === name) && !window.confirm(`فيه قالب اسمه "${name}". تحدّثه بالكلام ده؟`)) return;
    void run(async () => {
      const { template } = await post<{ template: EmailTemplate }>({ name, content: mail }, "/templates");
      setSaved((list) => [template, ...list.filter((t) => t.id !== template.id)]);
      setPicked(template.id);
      setBase(mail);
      setMessage({ text: "القالب اتحفظ." });
    });
  };

  const removeTemplate = (t: EmailTemplate) => {
    if (!window.confirm(`تمسح قالب "${t.name}"؟`)) return;
    void run(async () => {
      await request(`/templates?id=${encodeURIComponent(t.id)}`, { method: "DELETE" });
      setSaved((list) => list.filter((x) => x.id !== t.id));
    });
  };

  const toggleContent = () => {
    setShowContent((v) => !v);
    if (!groups) request<{ groups: { label: string; items: EmailItem[] }[] }>("/content").then((r) => setGroups(r.groups)).catch((e: Error) => setMessage({ text: e.message, error: true }));
  };
  const toggleItem = (item: EmailItem) =>
    update({ items: mail.items.some((i) => i.url === item.url) ? mail.items.filter((i) => i.url !== item.url) : [...mail.items, item] });

  const addFiles = (list: FileList | null) => {
    const chosen = [...(list ?? [])];
    if (!chosen.length) return;
    void run(async () => {
      if (mail.files.length + chosen.length > MAX_FILES) throw new Error(`أقصى عدد ${MAX_FILES} ملفات.`);
      if ([...mail.files, ...chosen].reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES) throw new Error("مجموع الملفات أكبر من 15 ميجا.");
      for (const file of chosen) {
        setMessage({ text: `بنرفع ${file.name}` });
        const uploaded = await uploadFile(file);
        changed();
        setMail((m) => ({ ...m, files: [...m.files, uploaded] }));
      }
      setMessage({ text: "الملفات جاهزة." });
    });
  };

  const addHero = (file?: File) => {
    if (!file) return;
    void run(async () => {
      const { url } = await uploadFile(file);
      update({ hero: url });
    });
  };

  const sendTest = () => run(async () => {
    await post({ action: "test", audience, content: mail });
    setMessage({ text: "اتبعتت نسخة تجربة على إيميلك." });
  });

  const prepare = () => run(async () => {
    let pending = Infinity;
    while (pending > 0) {
      const next = (await post<{ pending: number }>({ action: "sync" })).pending;
      if (next >= pending) throw new Error("التجهيز وقف. جرّب تاني.");
      pending = next;
      if (pending) setMessage({ text: `بنجهّز القايمة، فاضل ${pending}` });
    }
    setStats(await request<Stats>());
    setMessage({ text: "القايمة جاهزة." });
  });

  /** بيوقف الإرسال لو لسه فيه [مكان] متكمّلش */
  function ready() {
    const gap = unfinished(mail);
    if (gap) setMessage({ text: `ناقص حاجة: ${gap}`, error: true });
    return !gap;
  }

  const sendAll = () => {
    if (!stats || !ready() || !window.confirm(`الإيميل هيتبعت لـ ${stats.recipients} شخص، ومش هينفع يترجع. تبعت؟`)) return;
    void run(async () => {
      const r = await post<{ recipients: number }>({ action: "send", expected: stats.recipients, content: mail });
      setSent(true);
      setMessage({ text: `الإيميل بيتبعت لـ ${r.recipients} شخص.` });
    });
  };

  const sendDirect = () => {
    if (!ready() || !window.confirm(`الإيميل هيتبعت لـ:\n${emails.valid.join("\n")}\n\nتبعت؟`)) return;
    void run(async () => {
      requestId.current ||= crypto.randomUUID();
      const total: Direct = { sent: [], skipped: [], failed: [] };
      const chunk = mail.protect ? PROTECTED_CHUNK : DIRECT_CHUNK;
      for (let i = 0; i < emails.valid.length; i += chunk) {
        const r = await post<Direct>({ action: "direct", requestId: requestId.current, to: emails.valid.slice(i, i + chunk), content: mail });
        total.sent.push(...r.sent);
        total.skipped.push(...r.skipped);
        total.failed.push(...r.failed);
        setMessage({ text: `اتبعت لـ ${total.sent.length} من ${emails.valid.length}` });
      }
      setSent(!total.failed.length);
      setMessage({
        error: total.failed.length > 0 || !total.sent.length,
        text: [
          total.sent.length && `اتبعت لـ ${total.sent.length}.`,
          total.skipped.length && `متبعتش لـ ${total.skipped.join("، ")} عشان لغوا الاشتراك.`,
          total.failed.length && `فشل مع ${total.failed.join("، ")}. دوس إرسال تاني، واللي وصله مش هيوصله مرتين.`,
        ].filter(Boolean).join(" "),
      });
    });
  };

  const tooMany = emails.valid.length > MAX_RECIPIENTS;
  const query = search.trim().toLowerCase();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <div className="space-y-2">
          <label htmlFor="email-to" className="block text-sm font-medium">إلى</label>
          <div
            onClick={() => toInput.current?.focus()}
            className="flex min-h-14 cursor-text flex-wrap items-center gap-2 rounded-xl border border-border bg-background p-2 focus-within:ring-2 focus-within:ring-brand-500"
          >
            {audience === "all" ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 ps-3 text-sm font-medium text-brand-700 dark:bg-brand-900/30 dark:text-brand-200">
                كل المسجلين{stats ? ` (${stats.recipients})` : ""}
                <button type="button" aria-label="شيل كل المسجلين" onClick={() => { changed(); setAudience("emails"); }} className="grid h-10 w-10 place-items-center"><IconX size={16} aria-hidden /></button>
              </span>
            ) : (
              <>
                {list.map((email) => (
                  <span key={email} className={cn("inline-flex max-w-full items-center rounded-lg ps-3 text-sm", emails.invalid.includes(email) ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" : "bg-muted text-foreground")}>
                    <bdi className="truncate">{email}</bdi>
                    <button type="button" aria-label={`شيل ${email}`} onClick={() => { changed(); setList((l) => l.filter((x) => x !== email)); }} className="grid h-10 w-10 shrink-0 place-items-center"><IconX size={16} aria-hidden /></button>
                  </span>
                ))}
                <input
                  ref={toInput}
                  id="email-to"
                  type="text"
                  inputMode="email"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  dir={typing ? "ltr" : "rtl"}
                  aria-describedby="email-recipients-help"
                  placeholder={list.length ? "إيميل كمان" : "اكتب الإيميل اللي هتبعتله"}
                  className="h-10 min-w-0 flex-1 basis-52 bg-transparent px-2 text-base text-foreground focus:outline-none"
                  value={typing}
                  onChange={(e) => (/[\s,;،؛]/.test(e.target.value) ? commit(e.target.value) : (changed(), setTyping(e.target.value)))}
                  onBlur={() => typing && commit(typing)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commit(typing);
                    } else if (e.key === "Backspace" && !typing && list.length) {
                      changed();
                      setList((l) => l.slice(0, -1));
                    }
                  }}
                />
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p id="email-recipients-help" className={cn("text-sm", audience === "emails" && (emails.invalid.length || tooMany) ? "text-red-600" : "text-muted-foreground")}>
              {audience === "all"
                ? stats && `هيوصل لـ ${stats.recipients} من ${stats.registered} مسجّل${stats.unsubscribed > 0 ? ` (${stats.unsubscribed} لغوا الاشتراك)` : ""}`
                : list.some((e) => emails.invalid.includes(e)) ? "الإيميل اللي بالأحمر مكتوب غلط."
                : tooMany ? `أقصى عدد ${MAX_RECIPIENTS} إيميل في المرة.`
                : emails.valid.length > 1 ? `${emails.valid.length} مستلمين. كل واحد بيوصله إيميل لوحده.`
                : "لأكتر من إيميل، دوس Enter بعد كل واحد."}
            </p>
            {audience === "emails" && (
              <Button type="button" variant="soft" size="sm" onClick={() => { changed(); setAudience("all"); }}>
                <IconUsers size={16} aria-hidden />كل المسجلين{stats ? ` (${stats.recipients})` : ""}
              </Button>
            )}
          </div>
        </div>

        <Group title="القالب">
          <div className="flex flex-wrap gap-2">
            <Choice active={picked === "empty"} onClick={() => load("empty", EMPTY)}>فاضي</Choice>
            {BUILT_IN_TEMPLATES.map((t) => <Choice key={t.id} active={picked === t.id} onClick={() => load(t.id, t.content)}>{t.name}</Choice>)}
          </div>
          {saved.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="القوالب المحفوظة">
              {saved.map((t) => (
                <li key={t.id} className="flex items-center">
                  <Choice active={picked === t.id} onClick={() => load(t.id, t.content, t.name)}>{t.name}</Choice>
                  <button type="button" disabled={busy} onClick={() => removeTemplate(t)} aria-label={`امسح قالب ${t.name}`} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                    <IconTrash size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Group>

        <Group title="الشكل">
          <div className="flex flex-wrap gap-2">
            {DESIGNS.map((d) => <Choice key={d.id} active={mail.design === d.id} onClick={() => update({ design: d.id })}>{d.label}</Choice>)}
          </div>
        </Group>

        {mail.design === "classic" && (
          <Group title="الصورة">
            <div className="flex flex-wrap gap-2">
              <Choice active={!mail.hero} onClick={() => update({ hero: "" })}>من غير صورة</Choice>
              {EMAIL_HEROES.map((h) => (
                <button key={h.url} type="button" aria-pressed={mail.hero === h.url} aria-label={`صورة ${h.label}`} onClick={() => update({ hero: h.url })} className={cn("overflow-hidden rounded-xl border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500", mail.hero === h.url ? "border-brand-500" : "border-transparent")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={new URL(h.url).pathname} alt="" width={96} height={48} className="h-12 w-24 object-cover" />
                </button>
              ))}
              <input ref={heroInput} type="file" hidden accept=".jpg,.jpeg,.png" onChange={(e) => { addHero(e.target.files?.[0]); e.target.value = ""; }} />
              <Button type="button" variant="soft" disabled={busy} onClick={() => heroInput.current?.click()}><IconPhoto size={18} aria-hidden />صورة من عندك</Button>
            </div>
          </Group>
        )}

        <div className="space-y-4">
          <label className="block space-y-1.5 text-sm font-medium">
            <span>العنوان</span>
            <input className={inputClass} maxLength={150} {...field("subject")} />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>السطر اللي بيظهر جنب العنوان</span>
            <input className={inputClass} maxLength={200} {...field("preview")} />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>النص</span>
            <textarea className={inputClass} rows={14} maxLength={8000} {...field("body")} />
          </label>
        </div>

        <Group title="محتوى من الموقع">
          {mail.items.length > 0 && (
            <ul className="space-y-2">
              {mail.items.map((item) => (
                <li key={item.url} className="flex items-center gap-2 rounded-xl border border-border ps-4 text-sm">
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  <button type="button" onClick={() => toggleItem(item)} aria-label={`شيل ${item.title}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-red-600"><IconX size={18} aria-hidden /></button>
                </li>
              ))}
            </ul>
          )}
          <Button type="button" variant="soft" onClick={toggleContent} aria-expanded={showContent}><IconPlus size={18} aria-hidden />{showContent ? "اقفل القايمة" : "ضيف مقال أو كورس أو بريف"}</Button>
          {showContent && (
            <div className="space-y-3 rounded-xl border border-border p-3">
              <input type="search" aria-label="دوّر في محتوى الموقع" placeholder="دوّر بالاسم" className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="max-h-72 space-y-4 overflow-y-auto">
                {!groups && <p className="text-sm text-muted-foreground">بنحمّل المحتوى…</p>}
                {groups?.map((g) => {
                  const items = g.items.filter((i) => i.title.toLowerCase().includes(query));
                  return items.length > 0 && (
                    <div key={g.label}>
                      <p className="mb-1 text-xs font-semibold text-muted-foreground">{g.label}</p>
                      {items.map((item) => {
                        const on = mail.items.some((i) => i.url === item.url);
                        return (
                          <label key={item.url} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted">
                            <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand-500" checked={on} disabled={!on && mail.items.length >= MAX_ITEMS} onChange={() => toggleItem(item)} />
                            <span>{item.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">لحد {MAX_ITEMS} حاجات في الإيميل.</p>
            </div>
          )}
        </Group>

        <Group title="المرفقات">
          {mail.files.length > 0 && (
            <ul className="space-y-2">
              {mail.files.map((f) => (
                <li key={f.url} className="flex items-center gap-2 rounded-xl border border-border ps-4 text-sm">
                  <span className="min-w-0 flex-1 truncate"><bdi>{f.name}</bdi> <span className="text-muted-foreground">(<bdi>{fileSize(f.size)}</bdi>)</span></span>
                  <button type="button" onClick={() => update({ files: mail.files.filter((x) => x.url !== f.url) })} aria-label={`شيل ${f.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-red-600"><IconX size={18} aria-hidden /></button>
                </li>
              ))}
            </ul>
          )}
          <input ref={fileInput} type="file" multiple hidden accept={Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",")} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <Button type="button" variant="soft" disabled={busy || mail.files.length >= MAX_FILES} onClick={() => fileInput.current?.click()}><IconPaperclip size={18} aria-hidden />ارفع ملف</Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {audience === "all" ? "في الإرسال للكل، الملف بيظهر زرار تحميل جوه الإيميل." : "الملف بيوصل مرفق مع الإيميل."} لحد {MAX_FILES} ملفات، والواحد {MAX_FILE_LABEL}.
          </p>
          {(mail.protect || mail.files.some((f) => /\.pdf$/i.test(f.name))) && (
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-brand-500" checked={mail.protect} onChange={(e) => update({ protect: e.target.checked })} />
              <span>
                <span className="font-medium">اكتب إيميل المستلم على كل صفحة</span>
                <span className="mt-1 block text-muted-foreground">كل واحد بياخد نسخة PDF باسمه، فلو اتسربت تعرف جت من مين. بتشتغل مع الإيميلات اللي بتكتبها بس.</span>
              </span>
            </label>
          )}
        </Group>

        <Group title="الزرار (سيبه فاضي لو مش محتاجه)">
          <div className="grid gap-4 sm:grid-cols-2">
            <input aria-label="كلام الزرار" placeholder="كلام الزرار" className={inputClass} maxLength={60} {...field("buttonText")} />
            <input aria-label="رابط الزرار" dir="ltr" type="url" placeholder="https://" className={inputClass} {...field("buttonUrl")} />
          </div>
        </Group>

        <div className="space-y-3 border-t border-border pt-5">
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={sendTest} disabled={busy}>ابعت تجربة ليا</Button>
            {audience === "emails" ? (
              <Button variant="gradient" onClick={sendDirect} disabled={busy || sent || !emails.valid.length || emails.invalid.length > 0 || tooMany}>
                {emails.valid.length === 1 ? "ابعت لشخص واحد" : `ابعت لـ ${emails.valid.length} شخص`}
              </Button>
            ) : stats && stats.pending > 0 ? (
              <Button variant="gradient" onClick={prepare} disabled={busy}>جهّز قايمة المستلمين</Button>
            ) : (
              <Button variant="gradient" onClick={sendAll} disabled={busy || sent || !stats?.recipients}>ابعت لـ {stats?.recipients ?? "…"} شخص</Button>
            )}
          </div>
          {message && (
            <p role="status" className={cn("text-sm leading-relaxed", message.error ? "text-red-600" : "text-green-700")}>{message.text}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <input aria-label="اسم القالب" placeholder="اسم القالب" maxLength={60} className={cn(inputClass, "min-w-0 flex-1 basis-40")} value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
            <Button variant="soft" onClick={saveTemplate} disabled={busy || templateName.trim().length < 2}>احفظه قالب</Button>
          </div>
        </div>
      </div>
      <section aria-label="معاينة الإيميل" className="overflow-hidden rounded-2xl border border-border bg-background lg:sticky lg:top-24">
        <div className="border-b border-border px-5 py-4 text-sm">
          <p className="truncate text-base font-bold text-foreground">{mail.subject || "العنوان"}</p>
          <p className="truncate text-muted-foreground">{mail.preview || "السطر اللي بيظهر جنب العنوان"}</p>
        </div>
        <iframe
          title="شكل الإيميل"
          sandbox="allow-same-origin" // من غير سكريبتات، وعشان صور الموقع تظهر
          srcDoc={html}
          className="block h-[640px] w-full bg-white lg:h-[calc(100dvh-13rem)]"
        />
        {audience === "emails" && mail.files.length > 0 && (
          <p className="flex items-center gap-2 border-t border-border px-5 py-3 text-sm text-foreground">
            <IconPaperclip size={16} className="shrink-0" aria-hidden /><bdi className="truncate">{mail.files.map((f) => f.name).join("، ")}</bdi>
          </p>
        )}
      </section>
    </div>
  );
}
