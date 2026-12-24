"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { IconBell, IconDeviceMobileDown, IconX } from "@tabler/icons-react";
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

const OFFER_EVENT = "academy:push-offer";

/** نعرض تفعيل الإشعارات في لحظة ليها معنى (بعد تعليق أو رفع عمل). force بيتخطى "لاحقًا" */
export function offerPush(force = false) {
  window.dispatchEvent(new CustomEvent(OFFER_EVENT, { detail: { force } }));
}

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
// الحدث بيتمسك بسكريبت في الـ layout عشان ممكن يحصل قبل ما React يشتغل
declare global {
  interface Window { __installEvent?: InstallEvent | null }
}

function deviceInfo() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    standalone,
    // على الآيفون الإشعارات مش بتشتغل غير لو الموقع متضاف للشاشة الرئيسية
    needsIosInstall: ios && !standalone,
    embedded: /FBAN|FBAV|Instagram|TikTok|musical_ly/i.test(ua),
    push: "Notification" in window && "serviceWorker" in navigator && "PushManager" in window,
  };
}

/** الجهاز ده متسجل فعلاً للحساب ده؟ */
async function deviceRegistered(userId: string) {
  if (Notification.permission !== "granted" || readLocal(DEVICE_OWNER) !== userId) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const existing = await registration?.pushManager.getSubscription();
  return existing && matchesServerKey(existing) ? existing : null;
}

/** "push" تفعيل، "install" تثبيت أندرويد/كمبيوتر، "ios" خطوات الآيفون، "denied" الإذن مقفول */
type Mode = "push" | "install" | "ios" | "denied";

export function PushPrompt() {
  const pathname = usePathname();
  const { data, status } = useSession();
  const { success } = useToast();
  const userId = status === "authenticated" ? data.user?.id : undefined;
  const [shown, setShown] = useState<{ user: string; mode: Mode } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState(false);
  const activating = useRef(false);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  useEffect(() => {
    if (!userId) return;
    const user = userId;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function pickMode(force: boolean): Promise<Mode | null> {
      const device = deviceInfo();
      const snoozed = (key: string) => !force && Date.now() - Number(readLocal(`${key}.dismissed.${user}`) || 0) < SNOOZE_MS;
      if (device.needsIosInstall) return snoozed("push") ? null : "ios";
      if (device.push && publicKey) {
        const res = await fetch("/api/push", { cache: "no-store", signal: controller.signal });
        if (res.ok && (await res.json()).enabled) {
          const existing = await deviceRegistered(user);
          // Existing browser permission is not proof the server record survived.
          if (existing) await registerWithAcademy(existing, user, controller.signal);
          else if (Notification.permission === "denied") return force ? "denied" : null;
          else return snoozed("push") ? null : "push";
        }
      }
      return window.__installEvent && !device.standalone && !snoozed("install") ? "install" : null;
    }

    async function offer(delay: number, force: boolean) {
      let mode: Mode | null = null;
      try {
        mode = await pickMode(force);
      } catch {
        return;
      }
      if (controller.signal.aborted || !mode) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!controller.signal.aborted) setShown({ user, mode: mode! });
      }, delay);
    }

    const onOffer = (e: Event) => void offer(300, Boolean((e as CustomEvent<{ force: boolean }>).detail?.force));
    window.addEventListener(OFFER_EVENT, onOffer);
    void offer(5000, false);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener(OFFER_EVENT, onOffer);
    };
  }, [userId]);

  function dismiss() {
    if (userId && shown) writeLocal(`${shown.mode === "install" ? "install" : "push"}.dismissed.${userId}`, String(Date.now()));
    setShown(null);
    setFailure(false);
  }

  async function install() {
    const event = window.__installEvent;
    if (!event) { setShown(null); return; }
    window.__installEvent = null; // المتصفح بيسمح باستخدامه مرة واحدة
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "accepted") { setShown(null); success("التطبيق بيتثبّت على جهازك."); }
    else dismiss();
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
      window.dispatchEvent(new Event(REGISTERED_EVENT));
      success("الإشعارات اتفعّلت على الجهاز ده.");
      // الخطوة التانية: التطبيق على الشاشة الرئيسية
      setShown(window.__installEvent && !deviceInfo().standalone ? { user: userId, mode: "install" } : null);
    } catch {
      // Keep the local subscription and offer retry when only backend registration failed.
      if (currentUser.current === userId) setFailure(true);
    } finally {
      activating.current = false;
      setLoading(false);
    }
  }

  // «بيع جديد» بيتنزل كتطبيق لوحده، فمنعرضش تنزيل الأكاديمية فوقه
  if (!userId || shown?.user !== userId || pathname === "/admin/sales") return null;
  const { mode } = shown;
  const Icon = mode === "push" || mode === "denied" ? IconBell : IconDeviceMobileDown;
  const embedded = mode === "ios" && deviceInfo().embedded;
  const copy: Record<Mode, { title: string; body: string }> = {
    push: {
      title: "اعرف أول ما حد يعلّق على شغلك",
      body: failure ? "الإشعارات متفعّلتش. جرّب تاني." : "التعليقات والردود والرسائل توصلك على جهازك على طول.",
    },
    install: { title: "حط الأكاديمية على شاشتك", body: "تفتحها بضغطة زي أي تطبيق، ومن غير ما تاخد مساحة تُذكر." },
    ios: {
      title: "عايز الإشعارات توصلك على الآيفون؟",
      body: embedded
        ? "افتح ameen.academy من Safari الأول، وهنكمّل معاك من هناك."
        : "1. دوس زرار المشاركة في المتصفح. 2. اختار \"إضافة إلى الشاشة الرئيسية\". 3. افتح الأكاديمية من الأيقونة وفعّل الإشعارات.",
    },
    denied: { title: "الإشعارات مقفولة من المتصفح", body: "افتح إعدادات الموقع من القفل اللي جنب العنوان، واسمح بالإشعارات." },
  };

  return (
    <aside aria-label="إشعارات الجهاز" className="fixed bottom-4 [body:has(#admin-main)_&]:bottom-20 lg:[body:has(#admin-main)_&]:bottom-4 left-4 right-4 z-40 mx-auto max-w-md animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand-100 bg-background p-4 shadow-xl shadow-brand-500/10">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Icon size={22} aria-hidden="true" />
        </span>
        <div className="min-w-[9rem] flex-1">
          <p className="text-sm font-bold text-foreground">{copy[mode].title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{copy[mode].body}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {(mode === "push" || mode === "install") && (
            <button type="button" onClick={mode === "push" ? enable : install} disabled={loading} aria-busy={loading}
              className="min-h-11 rounded-lg bg-brand-600 px-3 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60">
              {mode === "install" ? "ثبّت" : loading ? "بنفعّل…" : failure ? "جرّب تاني" : "فعّل"}
            </button>
          )}
          <button type="button" onClick={dismiss} disabled={loading} aria-label="لاحقًا"
            className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
            <IconX size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}

const REGISTERED_EVENT = "academy:push-registered";

/** لصاحب العمل بس: بيختفي لو الجهاز ده متفعّل */
export function NotifyMeCard() {
  const { data } = useSession();
  const userId = data?.user?.id;
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const check = async () => {
      const device = deviceInfo();
      if (!device.push) { setNeeded(device.needsIosInstall); return; }
      setNeeded(!(await deviceRegistered(userId).catch(() => null)));
    };
    void check();
    window.addEventListener(REGISTERED_EVENT, check);
    return () => window.removeEventListener(REGISTERED_EVENT, check);
  }, [userId]);

  if (!needed) return null;
  return (
    <button type="button" onClick={() => offerPush(true)}
      className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-brand-50 p-4 text-right text-sm text-brand-700 transition hover:bg-brand-100">
      <IconBell size={22} className="shrink-0" aria-hidden="true" />
      <span><strong className="block">ده شغلك. فعّل الإشعارات</strong>عشان تعرف أول ما حد يعلّق عليه.</span>
    </button>
  );
}
