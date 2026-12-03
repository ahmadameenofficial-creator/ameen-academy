"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { apiClient, apiPut, API } from "@/lib/api";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string | null;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsData {
  notifications: NotificationItem[];
  unreadCount: number;
}

const EMPTY: NotificationsData = { notifications: [], unreadCount: 0 };

export function useNotifications(interval = 30_000) {
  const { data, status } = useSession();
  const userId = status === "authenticated" ? data.user?.id : undefined;
  const [result, setResult] = useState<{ userId: string; data: NotificationsData }>();
  const [failure, setFailure] = useState<{ userId: string; kind: "load" | "mark" }>();
  const [loadingFor, setLoadingFor] = useState<string>();
  const owner = useRef(userId);
  owner.current = userId;
  const request = useRef(0);
  const marking = useRef<string | undefined>(undefined);

  const fetchNotifications = useCallback(async () => {
    if (!userId || marking.current === userId) return;
    const generation = ++request.current;
    try {
      const next = await apiClient<NotificationsData>(API.notifications.list, { cache: "no-store" });
      if (owner.current !== userId || generation !== request.current) return;
      setResult({ userId, data: next });
      setFailure((previous) => previous?.kind === "load" ? undefined : previous);
    } catch {
      if (owner.current === userId && generation === request.current) setFailure({ userId, kind: "load" });
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const refreshIfVisible = () => { if (!document.hidden) void fetchNotifications(); };
    void fetchNotifications();
    const id = setInterval(refreshIfVisible, interval);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      ++request.current;
      clearInterval(id);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [fetchNotifications, interval, userId]);

  const markAllRead = useCallback(async () => {
    if (!userId || marking.current === userId) return;
    marking.current = userId;
    ++request.current; // A delayed poll must not restore the old unread count.
    setLoadingFor(userId);
    setFailure(undefined);
    try {
      await apiPut(API.notifications.markRead, {});
      if (owner.current === userId) {
        setResult((previous) => previous?.userId === userId ? ({
          userId, data: { unreadCount: 0, notifications: previous.data.notifications.map((item) => ({ ...item, isRead: true })) },
        }) : previous);
      }
    } catch {
      if (owner.current === userId) setFailure({ userId, kind: "mark" });
    } finally {
      if (marking.current === userId) marking.current = undefined;
      if (owner.current === userId) {
        setLoadingFor(undefined);
        void fetchNotifications();
      }
    }
  }, [userId, fetchNotifications]);

  const current = userId && result?.userId === userId ? result.data : EMPTY;
  const error = userId && failure?.userId === userId
    ? failure.kind === "mark" ? "معرفناش نعلّم الإشعارات كمقروءة." : "معرفناش نحمّل الإشعارات."
    : null;
  return { ...current, loading: !!userId && loadingFor === userId, error, markAllRead, refetch: fetchNotifications };
}
