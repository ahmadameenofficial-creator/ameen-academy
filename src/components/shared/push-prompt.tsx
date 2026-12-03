"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { IconBell, IconX } from "@tabler/icons-react";
import { useToast } from "@/components/ui/toast";

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const DEVICE_OWNER = "push.subscription.user";
const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

function readLocal(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeLocal(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Private browsing may restrict storage. */ }
}

function publicKeyBytes(key: string) {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const raw = atob((key + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function matchesServerKey(subscription: PushSubscription) {
  const actual = subscription.options.applicationServerKey;
  if (!actual || !publicKey) return true;
  const bytes = new Uint8Array(actual);
  const desired = publicKeyBytes(publicKey);
  return bytes.length === desired.length && bytes.every((byte, index) => byte === desired[index]);
}

async function registerWithAcademy(subscription: PushSubscription, userId: string, signal?: AbortSignal) {
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...subscription.toJSON(), userId }),
    signal,
  });
  if (!res.ok) throw new Error("registration failed");
}

async function activeWorker() {
  await navigator.serviceWorker.register("/sw.js");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("service worker readiness timed out")), 10_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function PushPrompt() {
  const { data, status } = useSession();
  const { success } = useToast();
  const userId = status === "authenticated" ? data.user?.id : undefined;
  const [visibleFor, setVisibleFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState(false);
  const activating = useRef(false);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  useEffect(() => {
    if (!userId || !publicKey || !("Notification" in window) || !("serviceWorker" in navigator) ||
      !("PushManager" in window) || Notification.permission === "denied") return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function inspectDevice() {
      try {
        const res = await fetch("/api/push", { cache: "no-store", signal: controller.signal });
        if (!res.ok || !(await res.json()).enabled) return;
        const registration = await navigator.serviceWorker.getRegistration("/");
        const existing = await registration?.pushManager.getSubscription();
        if (existing && matchesServerKey(existing) && readLocal(DEVICE_OWNER) === userId) {
          // Existing browser permission is not proof the server record survived.
          await registerWithAcademy(existing, userId!, controller.signal);
          if (!controller.signal.aborted) setVisibleFor(null);
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (controller.signal.aborted || Date.now() - Number(readLocal(`push.dismissed.${userId}`) || 0) < SNOOZE_MS) return;
      timer = setTimeout(() => {
        if (!controller.signal.aborted) setVisibleFor(userId!);
      }, 5000);
    }

    inspectDevice();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [userId]);

  function dismiss() {
    if (userId) writeLocal(`push.dismissed.${userId}`, String(Date.now()));
    setVisibleFor(null);
    setFailure(false);
  }

  async function enable() {
    if (!userId || !publicKey || activating.current) return;
    activating.current = true;
    setLoading(true);
    setFailure(false);
    try {
      // Ask immediately inside the user's gesture (required by mobile Safari).
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") { dismiss(); return; }

      const registration = await activeWorker();
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !matchesServerKey(subscription)) {
        await subscription.unsubscribe();
        subscription = null;
      }
      if (!subscription) {
        try {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: publicKeyBytes(publicKey),
          });
        } catch (error) {
          // Another tab may have successfully subscribed after our initial check.
          subscription = await registration.pushManager.getSubscription();
          if (!subscription || !matchesServerKey(subscription)) throw error;
        }
      }
      if (currentUser.current !== userId) return;
      await registerWithAcademy(subscription, userId);
      if (currentUser.current !== userId) return;
      writeLocal(DEVICE_OWNER, userId);
      success("إشعارات الجهاز اتفعّلت على المتصفح ده.");
      setVisibleFor(null);
    } catch {
      // Keep the local subscription and offer retry when only backend registration failed.
      if (currentUser.current === userId) setFailure(true);
    } finally {
      activating.current = false;
      setLoading(false);
    }
  }

  if (!userId || visibleFor !== userId) return null;

  return (
    <aside aria-label="إشعارات الجهاز" className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand-100 bg-background p-4 shadow-xl shadow-brand-500/10">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <IconBell size={22} aria-hidden="true" />
        </span>
        <div className="min-w-[9rem] flex-1">
          <p className="text-sm font-bold text-foreground">فعّل إشعارات الجهاز</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {failure ? "الإشعارات متفعّلتش. جرّب تاني؛ إشعارات الجرس الداخلي لسه متاحة." : "بننبهك للرسائل والردود وأخبار الأكاديمية. التفاصيل الخاصة جوّه حسابك."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={enable} disabled={loading} aria-busy={loading}
            className="min-h-11 rounded-lg bg-brand-600 px-3 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60">
            {loading ? "بنفعّل…" : failure ? "جرّب تاني" : "فعّل"}
          </button>
          <button type="button" onClick={dismiss} disabled={loading} aria-label="لاحقًا"
            className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
            <IconX size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
