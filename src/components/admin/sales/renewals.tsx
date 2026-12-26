"use client";

import { useEffect, useState } from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { renewText, whatsapp, type Renewal } from "@/lib/sales/customers";
import { day, Message, money, soft } from "./parts";

const KEY = "ameen.reminded";
const idOf = (r: Renewal) => `${r.customer.email}|${r.product}|${r.end}`;
const left = (n: number) => (n === 0 ? "بيخلص النهارده" : n === 1 ? "بيخلص بكرة" : n === 2 ? "فاضل يومين" : n > 0 ? `فاضل ${n} ${n < 11 ? "أيام" : "يوم"}` : n === -1 ? "خلص امبارح" : n === -2 ? "خلص من يومين" : `خلص من ${-n} ${-n < 11 ? "أيام" : "يوم"}`);

export function Renewals({ list, onRenew }: { list: Renewal[]; onRenew: (r: Renewal) => void }) {
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => { try { setSent(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { /* أول مرة */ } }, []);
  function mark(id: string) {
    setSent((old) => {
      const next = [id, ...old.filter((x) => x !== id)].slice(0, 200);
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* عادي */ }
      return next;
    });
  }
  if (!list.length) return <p className="py-6 text-center text-muted-foreground">مفيش اشتراك بيخلص خلال أسبوعين.</p>;
  const groups = [{ title: "قرب يخلص", rows: list.filter((r) => r.days >= 0) }, { title: "خلص ومجددش", rows: list.filter((r) => r.days < 0) }];
  return (
    <div className="space-y-8">
      {groups.filter((g) => g.rows.length).map((g) => (
        <section key={g.title}>
          <h2 className="mb-1 text-lg font-bold">{g.title} <span className="font-normal text-muted-foreground">{g.rows.length}</span></h2>
          <ul className="divide-y divide-border border-y border-border">
            {g.rows.map((r) => {
              const id = idOf(r);
              const text = renewText(r);
              return (
                <li key={id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold" dir="auto" style={{ textAlign: "right" }}>{r.customer.name || r.customer.email}</p>
                      <p className="text-sm text-muted-foreground"><bdi>{r.product}</bdi>، {day(r.end)}{r.amount > 0 && `، آخر مرة ${money(r.amount)} جنيه`}</p>
                    </div>
                    <p className={cn("shrink-0 text-sm font-bold", r.days >= 0 && r.days < 4 && "text-amber-800")}>{left(r.days)}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => onRenew(r)} className={cn(soft, "border-brand-500 bg-brand-500 text-white hover:bg-brand-600")}>جدّد</button>
                    <Message href={whatsapp(r.customer.phone, text, r.customer.user)} text={text} label="فكّره" onSend={() => mark(id)} />
                    {sent.includes(id) && <span className="inline-flex items-center gap-1 text-sm text-emerald-700"><IconCheck size={16} aria-hidden />فكّرته</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
