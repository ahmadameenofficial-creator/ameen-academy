"use client";

import { useState } from "react";
import { IconStar, IconStarFilled } from "@tabler/icons-react";
import { REVIEW_MAX } from "@/lib/review";

export function ReviewForm({ slug, initial }: { slug: string; initial: { rating: number; comment: string | null } | null }) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setMessage("اختار عدد النجوم الأول");
    setState("busy");
    setMessage("");
    try {
      const res = await fetch(`/api/courses/${slug}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error);
      setState("sent");
    } catch (err) {
      setMessage((err instanceof Error && err.message) || "رأيك متبعتش، جرّب تاني");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <section role="status" className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-bold text-foreground">وصلنا رأيك، شكراً</h2>
        <button type="button" onClick={() => setState("idle")} className="mt-1 min-h-11 text-sm font-semibold text-brand-700 hover:underline">عدّله</button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-bold text-foreground">{initial ? "رأيك في الكورس" : "الكورس فرق معاك في إيه؟"}</h2>

      <fieldset>
        <legend className="sr-only">تقييمك من 5 نجوم</legend>
        <div className="-ms-2 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} من 5`} className="sr-only" />
              {n <= rating ? <IconStarFilled aria-hidden className="size-7 text-amber-500" /> : <IconStar aria-hidden className="size-7 text-amber-500" />}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="review-comment" className="text-sm font-medium text-foreground">احكيلنا: كنت فين قبل الكورس وبقيت فين؟</label>
        <textarea id="review-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={REVIEW_MAX} rows={4} aria-describedby="review-note"
          className="mt-2 w-full rounded-xl border border-input bg-background px-4 py-3 text-base leading-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" />
        <p id="review-note" className="mt-1 text-xs leading-6 text-muted-foreground">الكلام ده ممكن ننشره في الموقع باسمك الأول. لو مش عايزه يظهر، ابعت النجوم بس.</p>
      </div>

      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <button type="submit" disabled={state === "busy"} className="min-h-11 rounded-xl bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {state === "busy" ? "بيتبعت..." : "ابعت رأيك"}
      </button>
    </form>
  );
}
