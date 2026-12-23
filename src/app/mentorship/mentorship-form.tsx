"use client";

import { useState } from "react";
import { apiPost, ApiError, API } from "@/lib/api";

const field = "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-brand-400";
const STAGES = ["لسه ببدأ", "بصمم ومفيش شغل", "بشتغل وعايز أكبر"];

export function MentorshipForm() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    setError("");
    setLoading(true);
    // إجابات الفورم بتتحفظ في خانة المصدر عشان تظهر في لوحة العملاء
    const source = [
      "منتورشيب",
      "المرحلة: " + value("stage"),
      "المشكلة: " + value("problem"),
      "الهدف: " + value("goal"),
      "ساعات/أسبوع: " + value("hours"),
      value("work") ? "شغله: " + value("work") : "",
    ].filter(Boolean).join(" | ");
    try {
      await apiPost(API.leads, { name: value("name"), phone: value("phone"), source });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "حصل مشكلة، جرّب تاني");
    }
    setLoading(false);
  }

  if (done) return <p role="status" className="font-bold text-brand-800">طلبك وصل. هكلّمك على الرقم اللي كتبته.</p>;

  return (
    <form onSubmit={submit} className="space-y-3">
      <input name="name" required minLength={2} maxLength={80} placeholder="اسمك" aria-label="اسمك" className={field} />
      <input name="phone" required inputMode="tel" dir="ltr" placeholder="رقم الواتساب" aria-label="رقم الواتساب" className={field + " text-right"} />
      <select name="stage" required defaultValue="" aria-label="إنت فين دلوقتي" className={field}>
        <option value="" disabled>إنت فين دلوقتي؟</option>
        {STAGES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <textarea name="problem" required maxLength={300} rows={2} placeholder="أكبر حاجة موقفاك؟" aria-label="أكبر حاجة موقفاك" className={field} />
      <input name="goal" required maxLength={200} placeholder="عايز توصل لإيه في 3 شهور؟" aria-label="هدفك في 3 شهور" className={field} />
      <input name="hours" required maxLength={20} placeholder="تقدر تدي كام ساعة في الأسبوع؟" aria-label="ساعاتك في الأسبوع" className={field} />
      <input name="work" maxLength={200} dir="ltr" placeholder="لينك لأحسن شغلك (اختياري)" aria-label="لينك شغلك" className={field + " text-right"} />
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <button disabled={loading} className="w-full rounded-full bg-brand-700 py-3 text-sm font-bold text-white disabled:opacity-60">
        {loading ? "بنبعت..." : "ابعت الطلب"}
      </button>
      <p className="text-center text-xs text-muted-foreground">رقمك بنستخدمه بس عشان نكلّمك بخصوص الاستشارة.</p>
    </form>
  );
}
