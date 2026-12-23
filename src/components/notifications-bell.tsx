"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  IconBell,
  IconBellFilled,
  IconCheck,
  IconX,
  IconLoader2,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/hooks/use-notifications";
import { getTimeAgo } from "@/lib/format";

const WIDTH = 352;
const GAP = 12;

export function NotificationsBell() {
  const { data: session } = useSession();
  const { notifications, unreadCount, loading, error, markAllRead, refetch } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const [place, setPlace] = useState({ top: 0, left: GAP, width: WIDTH });
  const bell = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    // القايمة لازم تفضل جوه الشاشة مهما كان مكان الجرس
    const position = () => {
      const rect = bell.current?.getBoundingClientRect();
      if (!rect) return;
      const screen = document.documentElement.clientWidth;
      const width = Math.min(WIDTH, screen - GAP * 2);
      setPlace({ top: rect.bottom + 8, left: Math.max(GAP, Math.min(rect.left, screen - width - GAP)), width });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsOpen(false);
      bell.current?.focus();
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  if (!session?.user) return null;

  return (
    <div className="relative">
      <button
        ref={bell}
        type="button"
        onClick={() => { setIsOpen(!isOpen); if (!isOpen) void refetch(); }}
        aria-label="الإشعارات"
        aria-expanded={isOpen}
        className="relative flex size-10 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        {unreadCount > 0 ? (
          <>
            <IconBellFilled className="h-5 w-5 text-brand-500" />
            <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-brand-500 text-[10px] font-bold text-white flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          </>
        ) : (
          <IconBell className="h-5 w-5" />
        )}
      </button>

      {/* برّه الهيدر: تأثير الزجاج مبيشتغلش جوه عنصر عليه blur تاني */}
      {isOpen && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setIsOpen(false)} />
          <div
            role="dialog"
            aria-label="الإشعارات"
            dir="rtl"
            style={place}
            className="fixed z-[61] flex max-h-[min(28rem,70dvh)] flex-col overflow-hidden rounded-3xl border border-white/70 bg-white/55 shadow-[0_24px_60px_-16px_rgba(63,4,168,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-black/5 backdrop-blur-2xl backdrop-saturate-150 animate-in fade-in-0 zoom-in-95 duration-200 motion-reduce:animate-none"
          >
            <div className="flex items-center justify-between border-b border-black/5 py-2 pe-2 ps-4">
              <span className="text-base font-bold text-foreground">الإشعارات</span>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-10 rounded-full hover:bg-white/60"
                    onClick={markAllRead}
                    aria-label="علّم كل الإشعارات كمقروءة"
                    disabled={loading}
                  >
                    {loading ? (
                      <IconLoader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <IconCheck className="h-4 w-4" />
                    )}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-10 rounded-full hover:bg-white/60"
                  onClick={() => setIsOpen(false)}
                  aria-label="اقفل الإشعارات"
                >
                  <IconX className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="min-h-0 overflow-y-auto space-y-1 overscroll-contain p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {error && <p role="status" className="px-4 pt-3 text-sm text-muted-foreground">{error} <button type="button" className="underline" onClick={() => refetch()}>حدّث القائمة</button></p>}
              {notifications.length === 0 && !error ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  مفيش إشعارات
                </div>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.link || "/dashboard"}
                    className={`block rounded-2xl px-3 py-3 text-sm transition-colors hover:bg-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                      !n.isRead ? "bg-brand-500/10" : ""
                    }`}
                    onClick={() => setIsOpen(false)}
                  >
                    <p className="text-right font-semibold text-foreground">{n.title}</p>
                    {n.message && (
                      <p className="mt-0.5 line-clamp-2 break-words text-right text-[13px] leading-6 text-slate-700">
                        {n.message}
                      </p>
                    )}
                    <span className="mt-1 block text-xs text-slate-700">
                      {getTimeAgo(n.createdAt)}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
