"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { renderCampaignHtml, type CampaignContent } from "@/lib/campaign-email";

const DRAFT: CampaignContent = {
  subject: "33 درس تصميم ببلاش: من الصفر لأول عميل",
  preview: "أساسيات التصميم، أدوات الـAI، والتسعير. بالعربي وخطوة بخطوة.",
  body: `أهلاً بيك،

كتير بيتعلموا برامج التصميم، وبعدها يقفوا عند نفس السؤال: إزاي حد يدفعلي مقابل شغلي؟

عشان السؤال ده عملت كورس "مصمم يكسب". 33 درس قصير، مجاني بالكامل، وبيمشي معاك بالترتيب:

- تفهم العميل وتفكر زي مصمم محترف
- تتعلم أساسيات التصميم وطريقة الشغل الصح
- تستخدم أدوات الـAI في شغل حقيقي
- تسعّر شغلك وتجيب أول عميل

مش محتاج خبرة قبل كده. ابدأ بالدرس الأول النهارده، وكمّل على مهلك.

أحمد أمين
مؤسس أكاديمية أمين`,
  buttonText: "ابدأ الدرس الأول",
  buttonUrl: "https://ameen.academy/courses/free-design-roadmap-2026",
};

interface Stats {
  registered: number;
  recipients: number;
  unsubscribed: number;
  pending: number;
}

async function call<T>(init?: object): Promise<T> {
  const res = await fetch("/api/admin/email", init && {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(init),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حصلت مشكلة. جرّب تاني.");
  return data;
}

const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-500";

export function EmailComposer() {
  const [mail, setMail] = useState(DRAFT);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    call<Stats>().then(setStats).catch((e: Error) => setMessage({ text: e.message, error: true }));
  }, []);

  const set = (key: keyof CampaignContent) => (e: { target: { value: string } }) => {
    setSent(false);
    setMail((m) => ({ ...m, [key]: e.target.value }));
  };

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

  const sendTest = () => run(async () => {
    await call({ action: "test", ...mail });
    setMessage({ text: "اتبعتت نسخة تجربة على إيميلك." });
  });

  const prepare = () => run(async () => {
    let pending = Infinity;
    while (pending > 0) {
      const next = (await call<{ pending: number }>({ action: "sync" })).pending;
      if (next >= pending) throw new Error("التجهيز وقف. جرّب تاني.");
      pending = next;
      if (pending) setMessage({ text: `بنجهّز القايمة، فاضل ${pending}` });
    }
    setStats(await call<Stats>());
    setMessage({ text: "القايمة جاهزة." });
  });

  const send = () => {
    if (!stats || !window.confirm(`الإيميل هيتبعت لـ ${stats.recipients} شخص، ومش هينفع يترجع. تبعت؟`)) return;
    void run(async () => {
      const r = await call<{ recipients: number }>({ action: "send", expected: stats.recipients, ...mail });
      setSent(true);
      setMessage({ text: `الإيميل بيتبعت لـ ${r.recipients} شخص.` });
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        {stats && (
          <p className="text-sm text-muted-foreground">
            هيوصل لـ <strong className="text-foreground">{stats.recipients}</strong> من {stats.registered} مسجّل
            {stats.unsubscribed > 0 && ` (${stats.unsubscribed} لغوا الاشتراك)`}
          </p>
        )}
        <label className="block space-y-1.5 text-sm font-medium">
          <span>العنوان</span>
          <input className={inputClass} value={mail.subject} onChange={set("subject")} />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>السطر اللي بيظهر جنب العنوان</span>
          <input className={inputClass} value={mail.preview} onChange={set("preview")} />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>النص</span>
          <textarea className={inputClass} rows={16} value={mail.body} onChange={set("body")} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium">
            <span>كلام الزرار</span>
            <input className={inputClass} value={mail.buttonText} onChange={set("buttonText")} />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>رابط الزرار</span>
            <input dir="ltr" className={inputClass} value={mail.buttonUrl} onChange={set("buttonUrl")} />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={sendTest} disabled={busy}>ابعت تجربة ليا</Button>
          {stats && stats.pending > 0 ? (
            <Button variant="gradient" onClick={prepare} disabled={busy}>جهّز قايمة المستلمين</Button>
          ) : (
            <Button variant="gradient" onClick={send} disabled={busy || sent || !stats?.recipients}>
              ابعت لـ {stats?.recipients ?? "…"} شخص
            </Button>
          )}
        </div>
        {message && (
          <p role="status" className={`text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>{message.text}</p>
        )}
      </div>
      <iframe
        title="معاينة الإيميل"
        sandbox=""
        srcDoc={renderCampaignHtml(mail, "#")}
        className="h-[720px] w-full rounded-2xl border border-border bg-white"
      />
    </div>
  );
}
