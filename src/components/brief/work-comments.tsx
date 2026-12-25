"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { IconArrowBackUp, IconMessageStar, IconRosetteDiscountCheckFilled, IconSend2, IconTrash, IconX } from "@tabler/icons-react";
import type { WorkComment } from "@/lib/brief/work-comments";
import { Badge } from "@/components/ui/badge";
import { offerPush } from "@/components/shared/push-prompt";
import { cn, formatDate, getInitials } from "@/lib/utils";

/** بدايات جاهزة، عشان التقييم يبقى مفيد مش "حلو" وخلاص */
const STARTERS = ["أحلى حاجة فيه: ", "لو مكانك هغيّر: ", "جرّب كده: "];

type Item = WorkComment & { pending?: boolean };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حصلت مشكلة. جرّب تاني.");
  return data;
}

/** initial فاضي = نحمّل التعليقات من السيرفر (نافذة المعرض) */
export function WorkComments({ workId, authorId, initial, onCount }: {
  workId: string;
  /** صاحب العمل: بيرد على التقييمات، فمش بنعرض عليه يقيّم نفسه */
  authorId?: string;
  initial?: WorkComment[];
  onCount?: (count: number) => void;
}) {
  const { data: session, status } = useSession();
  const reduceMotion = useReducedMotion();
  const [items, setItems] = useState<Item[] | null>(initial ?? null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Item | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const url = `/api/brief/submissions/${workId}/comments`;
  const me = session?.user;
  const isAuthor = Boolean(me?.id) && me?.id === authorId;

  useEffect(() => {
    if (initial) return;
    let active = true;
    request<{ comments: WorkComment[] }>(url)
      .then((r) => active && setItems(r.comments))
      .catch((e: Error) => { if (active) { setItems([]); setError(e.message); } });
    return () => { active = false; };
  }, [initial, url]);

  const count = items?.length;
  useEffect(() => { if (count !== undefined) onCount?.(count); }, [count, onCount]);

  function resize() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }
  useEffect(resize, [text]);

  function reply(item: Item) {
    setReplyTo(item);
    inputRef.current?.focus();
  }

  function start(text: string) {
    setText(text);
    const el = inputRef.current;
    el?.focus();
    requestAnimationFrame(() => el?.setSelectionRange(text.length, text.length));
  }

  async function send() {
    const content = text.trim();
    if (!content || !me?.id || sending) return;
    const target = replyTo;
    const temp: Item = {
      id: `temp-${Date.now()}`,
      content,
      createdAt: new Date().toISOString(),
      parentId: target ? target.parentId ?? target.id : null,
      user: { id: me.id, name: me.name || "أنا", image: me.image ?? null, isTeam: me.role !== "STUDENT", isAhmed: false },
      pending: true,
    };
    // يظهر فوراً، ولو الحفظ فشل النص يرجع مكانه
    setItems((list) => [...(list ?? []), temp]);
    setText("");
    setReplyTo(null);
    setError(null);
    setSending(true);
    try {
      const { comment } = await request<{ comment: WorkComment }>(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, parentId: target?.id }),
      });
      setItems((list) => (list ?? []).map((i) => (i.id === temp.id ? comment : i)));
      offerPush();
    } catch (e) {
      setItems((list) => (list ?? []).filter((i) => i.id !== temp.id));
      setText((current) => current || content);
      setReplyTo(target);
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function remove(item: Item) {
    if (!window.confirm("تمسح التعليق؟")) return;
    const before = items;
    setItems((list) => (list ?? []).filter((i) => i.id !== item.id && i.parentId !== item.id));
    setError(null);
    try {
      await request(`${url}?comment=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    } catch (e) {
      setItems(before);
      setError((e as Error).message);
    }
  }

  const comments = (items ?? []).filter((i) => !i.parentId);
  // تقييم المهندس أحمد أول حاجة
  const roots = [...comments.filter((i) => i.user.isAhmed), ...comments.filter((i) => !i.user.isAhmed)];
  const row = (item: Item) => (
    <motion.li
      key={item.id}
      layout={!reduceMotion}
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: item.pending ? 0.6 : 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
    >
      <div className="flex gap-3">
        <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-xs font-bold text-brand-700">
          {item.user.image
            ? <Image src={item.user.image} alt="" fill unoptimized sizes="36px" className="object-cover" />
            : getInitials(item.user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className={cn("rounded-2xl rounded-ss-md px-4 py-3", item.user.isTeam ? "bg-brand-50 dark:bg-brand-900/30" : "bg-muted", item.user.isAhmed && !item.parentId && "ring-2 ring-inset ring-brand-300")}>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
              {item.user.name}
              {item.user.isAhmed && !item.parentId
                ? <span className="inline-flex items-center gap-1 text-xs text-brand-700 dark:text-brand-300"><IconRosetteDiscountCheckFilled size={16} aria-hidden />تقييم المهندس أحمد</span>
                : item.user.isTeam && <Badge variant="soft">الأكاديمية</Badge>}
            </div>
            <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-foreground">{item.content}</p>
          </div>
          <div className="flex items-center gap-1 px-2 text-xs text-muted-foreground">
            <time dateTime={item.createdAt} suppressHydrationWarning>{item.pending ? "بيتبعت…" : formatDate(item.createdAt)}</time>
            {!item.pending && me && (
              <button type="button" onClick={() => reply(item)} className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-brand-600">
                <IconArrowBackUp size={14} aria-hidden /> رد
              </button>
            )}
            {!item.pending && me && (me.id === item.user.id || me.role === "ADMIN") && (
              <button type="button" onClick={() => remove(item)} aria-label="مسح التعليق" className="grid size-11 place-items-center hover:text-red-600">
                <IconTrash size={14} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.li>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
        {items === null ? (
          <div aria-label="بيحمّل التعليقات" className="space-y-4">
            {[0, 1].map((i) => (
              <div key={i} className="flex gap-3">
                <span className="size-9 animate-pulse rounded-full bg-muted" />
                <span className="h-16 flex-1 animate-pulse rounded-2xl bg-muted" />
              </div>
            ))}
          </div>
        ) : !roots.length ? (
          <p className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
            <IconMessageStar size={28} aria-hidden />
            {isAuthor ? "لسه محدش قيّم مشروعك. شاركه مع صحابك واسألهم عن رأيهم." : "لسه محدش قيّم المشروع ده. ابدأ انت."}
          </p>
        ) : (
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {roots.flatMap((root) => {
                const replies = (items ?? []).filter((i) => i.parentId === root.id);
                return [
                  row(root),
                  replies.length > 0 && (
                    <li key={`${root.id}-replies`} className="ps-12"><ul className="space-y-3">{replies.map(row)}</ul></li>
                  ),
                ];
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className="mt-3 border-t border-border pt-3">
        {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
        {status === "unauthenticated" ? (
          <Link
            href={`/login?callbackUrl=${encodeURIComponent(`/brief/submissions/${workId}#comments`)}`}
            className="flex min-h-12 items-center justify-center rounded-xl bg-brand-50 text-sm font-bold text-brand-700 hover:bg-brand-100"
          >
            سجّل دخولك عشان تقيّم المشروع
          </Link>
        ) : (
          <>
            {replyTo && (
              <p className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>بترد على <strong className="text-foreground">{replyTo.user.name}</strong></span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="إلغاء الرد" className="grid size-9 place-items-center"><IconX size={14} /></button>
              </p>
            )}
            {!text && !replyTo && me && !isAuthor && (
              <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="بدايات جاهزة">
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => start(s)} className="min-h-10 rounded-full border border-border px-3 text-xs font-medium hover:bg-muted">{s.replace(": ", "")}</button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-border bg-background p-1.5 focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100">
              <textarea
                ref={inputRef}
                rows={1}
                value={text}
                maxLength={1000}
                id={`rate-${workId}`}
                aria-label={isAuthor ? "رد على التقييمات" : "اكتب رأيك في المشروع"}
                placeholder={isAuthor ? "رد أو اشرح فكرتك" : "اكتب رأيك في المشروع"}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
                className="min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-base leading-6 outline-none sm:text-sm"
              />
              <button
                type="button"
                onClick={send}
                disabled={!text.trim() || sending || !me}
                aria-label="ابعت التعليق"
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-white transition active:scale-95 disabled:opacity-40"
              >
                <IconSend2 size={18} className="rotate-180" aria-hidden />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
