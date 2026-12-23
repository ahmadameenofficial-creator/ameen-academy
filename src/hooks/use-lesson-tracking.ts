"use client";

import { useEffect, useRef, type RefObject } from "react";
import { API } from "@/lib/api";
import { readPlayerMessage, STARTED_AT, WatchTracker } from "@/lib/watch-tracker";

const SAVE_EVERY = 30; // ثانية مشاهدة

// الاتنين بيردّوا بمكان التشغيل بعد ما نطلب منهم مرة: يوتيوب، وBunny (بروتوكول player.js)
const SUBSCRIBE = [
  JSON.stringify({ event: "listening", id: "lesson", channel: "widget" }),
  JSON.stringify({ context: "player.js", version: "0.0.11", method: "addEventListener", value: "timeupdate", listener: "lesson" }),
];

/** بيسجّل المشاهدة ومكان الوقوف، وبيعلّم الدرس مكتمل لما يتشاف */
export function useLessonTracking(iframe: RefObject<HTMLIFrameElement | null>, { lessonId, enabled, watchedBefore, isCompleted, onComplete }: {
  lessonId: string;
  enabled: boolean;
  watchedBefore: number;
  isCompleted: boolean;
  onComplete: () => void;
}) {
  const live = useRef({ isCompleted, onComplete });
  live.current = { isCompleted, onComplete };

  useEffect(() => {
    if (!enabled) return;
    const tracker = new WatchTracker(watchedBefore);
    let savedAt = 0;
    let done = live.current.isCompleted;
    let stopped = false;
    let heard = false;

    const save = async (extra?: { isCompleted: true }) => {
      savedAt = tracker.session;
      try {
        const res = await fetch(API.progress.track, {
          method: "POST",
          keepalive: true, // يكمّل حتى لو الطالب قفل الصفحة
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lessonId, watchedSeconds: tracker.watched, lastPosition: tracker.resumeAt, ...extra }),
        });
        if (res.status === 401 || res.status === 403) stopped = true;
        return res.ok;
      } catch {
        return false;
      }
    };

    const onMessage = (e: MessageEvent) => {
      if (stopped || !iframe.current || e.source !== iframe.current.contentWindow) return;
      const reading = readPlayerMessage(e.data);
      if (!reading) return;
      heard = true;
      tracker.update(reading.time, reading.duration);
      if (!done && !live.current.isCompleted && tracker.isComplete) {
        done = true;
        void save({ isCompleted: true }).then((ok) => {
          if (ok) live.current.onComplete();
          else setTimeout(() => { done = false; }, 15_000); // النت قطع: نجرّب تاني
        });
        return;
      }
      const isNew = savedAt === 0 && tracker.session >= STARTED_AT;
      if (isNew || (savedAt > 0 && tracker.session - savedAt >= SAVE_EVERY)) void save();
    };

    const onHide = () => {
      if (document.visibilityState === "hidden" && !stopped && tracker.session >= STARTED_AT && tracker.session > savedAt) void save();
    };
    const subscribe = () => SUBSCRIBE.forEach((m) => iframe.current?.contentWindow?.postMessage(m, "*"));
    const timer = setInterval(() => (heard ? clearInterval(timer) : subscribe()), 1000);

    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(timer);
      window.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onHide);
      if (!stopped && tracker.session >= STARTED_AT && tracker.session > savedAt) void save();
    };
    // المتابعة بتبدأ مرة واحدة لكل درس؛ watchedBefore بيتغيّر مع التحديث ومينفعش يعيد العدّ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, enabled, iframe]);
}
