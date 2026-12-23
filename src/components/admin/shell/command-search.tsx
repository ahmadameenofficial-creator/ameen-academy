"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { IconSearch } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import type { AccessRole } from "@/lib/staff-roles";
import type { SearchHit } from "@/app/api/admin/search/route";
import { navFor } from "./nav-items";

type Row = { key: string; title: string; hint: string | null; kind: string; href: string };

/** بحث سريع من أي صفحة: Ctrl+K على الكمبيوتر، وزرار البحث على الموبايل */
export function CommandSearch({ role, compact }: { role: AccessRole; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (compact) return; // نسخة واحدة بس تسمع الاختصار
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact]);

  useEffect(() => {
    const term = q.trim();
    setIndex(0);
    if (term.length < 2) {
      setHits([]);
      setState("idle");
      return;
    }
    const abort = new AbortController();
    setState("loading");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: abort.signal });
        if (!res.ok) throw new Error();
        setHits((await res.json()).hits);
        setState("idle");
      } catch {
        if (!abort.signal.aborted) setState("error");
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q]);

  const rows = useMemo<Row[]>(() => {
    const term = q.trim();
    const pages = navFor(role).flatMap((g) => g.items).filter((i) => i.label.includes(term));
    return [
      ...hits.map((h) => ({ key: h.kind + h.id, title: h.title, hint: h.hint, kind: h.kind, href: h.href })),
      ...pages.map((p) => ({ key: p.href, title: p.label, hint: null, kind: "صفحة", href: p.href })),
    ];
  }, [hits, q, role]);

  const go = (row: Row | undefined) => {
    if (!row) return;
    setOpen(false);
    setQ("");
    router.push(row.href);
  };
  const move = (step: number) => {
    if (!rows.length) return;
    const next = (index + step + rows.length) % rows.length;
    setIndex(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="بحث سريع"
        className={cn(
          "flex items-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          compact ? "size-11 justify-center" : "h-10 w-full border border-brand-100 bg-background px-3 hover:border-brand-300"
        )}
      >
        <IconSearch size={compact ? 21 : 16} aria-hidden />
        {!compact && <><span className="flex-1 text-start">دوّر على طالب أو درس</span><kbd dir="ltr" className="font-sans text-xs">Ctrl K</kbd></>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content dir="rtl" aria-describedby={undefined} className="fixed inset-x-3 top-[8dvh] z-50 mx-auto flex max-h-[70dvh] max-w-xl flex-col overflow-hidden rounded-2xl bg-background shadow-2xl outline-none">
          <Dialog.Title className="sr-only">بحث سريع</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <IconSearch size={18} className="text-brand-600" aria-hidden />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls="admin-search-results"
              aria-activedescendant={rows[index] ? `admin-hit-${index}` : undefined}
              aria-label="اكتب اسم طالب أو درس أو صفحة"
              placeholder="اسم طالب، درس، أو صفحة…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
                if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
                if (e.key === "Enter") { e.preventDefault(); go(rows[index]); }
              }}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul ref={list} id="admin-search-results" role="listbox" aria-label="النتايج" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {rows.map((row, i) => (
              <li key={row.key} id={`admin-hit-${i}`} role="option" aria-selected={i === index} onMouseMove={() => setIndex(i)} onClick={() => go(row)}
                className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3", i === index && "bg-brand-50")}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{row.title}</span>
                  {row.hint && <span className="block truncate text-xs text-muted-foreground"><bdi>{row.hint}</bdi></span>}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{row.kind}</span>
              </li>
            ))}
          </ul>
          <p role="status" className="px-5 pb-4 text-sm text-muted-foreground empty:hidden">
            {state === "loading" ? "بندوّر…" : state === "error" ? "البحث وقف. اكتب تاني." : rows.length === 0 ? "مفيش نتايج بالاسم ده." : null}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
