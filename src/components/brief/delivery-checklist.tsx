"use client";

import { useState } from "react";

export function DeliveryChecklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<number[]>([]);
  if (!items.length) return null;
  return <section className="space-y-3 rounded-xl border bg-muted/30 p-4 print:hidden">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">راجع تسليمك قبل ما ترفع التصميم</h3>
      <span role="status" className="text-sm font-semibold text-brand-600">{done.length} من {items.length}</span>
    </div>
    <ul className="space-y-2">
      {items.map((item, i) => <li key={i}>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-background p-2 text-sm">
          <input type="checkbox" checked={done.includes(i)} className="mt-1"
            onChange={e => setDone(prev => e.target.checked ? [...prev, i] : prev.filter(v => v !== i))} />
          <span>{item}</span>
        </label>
      </li>)}
    </ul>
  </section>;
}
