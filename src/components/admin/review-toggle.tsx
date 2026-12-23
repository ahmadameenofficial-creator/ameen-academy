"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";

export function ReviewToggle({ id, comment, shown }: { id: string; comment: string; shown: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { error } = useToast();

  async function toggle() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ show: !shown, comment }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error);
      router.refresh();
    } catch (e) {
      error((e instanceof Error && e.message) || "حصلت مشكلة، جرّب تاني");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={toggle} disabled={busy}
      className={`min-h-11 shrink-0 rounded-lg px-4 text-sm font-semibold disabled:opacity-50 ${shown ? "border border-border hover:bg-muted" : "bg-brand-600 text-white hover:bg-brand-700"}`}>
      {shown ? "اخفيه من الموقع" : "اظهره في الموقع"}
    </button>
  );
}
