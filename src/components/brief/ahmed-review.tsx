"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconClock, IconLoader2, IconRosetteDiscountCheckFilled, IconUserStar } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/** ختم بيظهر لكل الزوار على العمل اللي المهندس أحمد قيّمه */
export function AhmedStamp({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-background/95 px-2.5 py-1 text-xs font-bold text-brand-700 shadow-sm dark:text-brand-300", className)}>
      <IconRosetteDiscountCheckFilled size={16} aria-hidden />قيّمه المهندس أحمد
    </span>
  );
}

const TOPICS = ["الفكرة", "الألوان", "الخطوط", "التوزيع"];

/** لصاحب العمل بس: يطلب التقييم، أو يشوف إن طلبه وصل ويلغيه */
export function AskAhmed({ workId, asked, className }: { workId: string; asked: boolean; className?: string }) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [open, setOpen] = useState(false);
  const [topics, setTopics] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/brief/submissions/${workId}/ahmed`, {
        method,
        ...(method === "POST" && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ focus: [topics.join("، "), question.trim()].filter(Boolean).join(". ") }),
        }),
      }).catch(() => null);
      if (!res) throw new Error("النت فصل. جرّب تاني.");
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "الطلب متبعتش. جرّب تاني.");
      success(method === "POST" ? "طلبك وصل للمهندس أحمد" : "الطلب اتلغى");
      setOpen(false);
      setTopics([]);
      setQuestion("");
      router.refresh();
    } catch (e) {
      if (method === "POST") setError((e as Error).message);
      else toastError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (asked) return (
    <div className={cn("flex min-h-11 items-center justify-between gap-2 rounded-xl bg-brand-50 ps-3 text-sm dark:bg-brand-900/30", className)}>
      <span className="flex items-center gap-2 font-semibold text-brand-700 dark:text-brand-300"><IconClock size={18} aria-hidden />طلبك عند المهندس أحمد</span>
      <button type="button" disabled={busy} onClick={() => send("DELETE")} className="min-h-11 px-3 text-xs text-muted-foreground underline-offset-4 hover:underline">إلغاء</button>
    </div>
  );

  return (
    <>
      <Button variant="gradient" className={cn("w-full", className)} onClick={() => { setError(""); setOpen(true); }}>
        <IconUserStar size={18} aria-hidden />اطلب تقييم المهندس أحمد
      </Button>
      <Dialog open={open} onOpenChange={(o) => { if (!busy) setOpen(o); }}>
        <DialogContent dir="rtl" className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto p-5">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send("POST"); }}>
            <DialogHeader className="text-start sm:text-start">
              <DialogTitle className="pe-8 leading-relaxed">اطلب تقييم المهندس أحمد</DialogTitle>
              <DialogDescription className="leading-relaxed">هيشوف مشروعك ويكتبلك رأيه بنفسه، وهيوصلك إشعار أول ما يقيّمه. طلب واحد في المرة، فاختار أهم مشروع عندك.</DialogDescription>
            </DialogHeader>
            <fieldset disabled={busy}>
              <legend className="mb-2 text-sm font-medium">عايزه يركّز على إيه؟ (اختياري)</legend>
              <div className="flex flex-wrap gap-2">
                {TOPICS.map((t) => {
                  const on = topics.includes(t);
                  return (
                    <button key={t} type="button" aria-pressed={on} onClick={() => setTopics(on ? topics.filter((x) => x !== t) : [...topics, t])}
                      className={cn("min-h-11 rounded-full border px-4 text-sm transition-colors", on ? "border-brand-500 bg-brand-50 font-semibold text-brand-700 dark:bg-brand-900/30 dark:text-brand-300" : "border-border hover:bg-muted")}>
                      {t}
                    </button>
                  );
                })}
              </div>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={140} aria-label="سؤال للمهندس أحمد" placeholder="أو اكتبله سؤالك"
                className="mt-3 h-12 w-full rounded-xl border border-input bg-background px-3 text-base focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:text-sm" />
            </fieldset>
            {error && <p role="alert" className="text-sm leading-relaxed text-red-700 dark:text-red-400">{error}</p>}
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={busy}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}{busy ? "بنبعت..." : "ابعت الطلب"}</Button>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>رجوع</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
