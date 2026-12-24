"use client";

import { useEffect, useState } from "react";
import { IconDownload } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

interface InstallEvent extends Event { prompt: () => Promise<unknown> }
const PART = 3 * 1024 * 1024;

export function BookFile({ ready, onDone }: { ready: boolean; onDone: () => void }) {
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

export function Install() {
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
