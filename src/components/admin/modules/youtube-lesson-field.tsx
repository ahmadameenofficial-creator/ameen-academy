"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiPut } from "@/lib/api";
import { readYouTubeVideoId, youtubeLessonLinks } from "@/lib/lesson-youtube";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

export function YouTubeLessonField({ lessonId, videoId }: { lessonId: string; videoId: string | null }) {
  const inputId = `youtube-link-${lessonId}`;
  const getLink = (id: string | null) => youtubeLessonLinks(id, 0)?.watch ?? "";
  const [savedId, setSavedId] = useState(videoId);
  const [link, setLink] = useState(getLink(videoId));
  const [saving, setSaving] = useState(false);
  const { success, error } = useToast();
  const router = useRouter();

  async function save(value: string | null) {
    if (value !== null && !readYouTubeVideoId(value)) {
      error("حط رابط فيديو يوتيوب صحيح.");
      return;
    }
    setSaving(true);
    try {
      const data = await apiPut<{ youtubeVideoId: string | null }>(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}/youtube`, { link: value }
      );
      setSavedId(data.youtubeVideoId);
      setLink(getLink(data.youtubeVideoId));
      success(value === null ? "اتشال رابط يوتيوب. الملف القديم على Bunny ماتغيرش." : "اتحفظ رابط يوتيوب للدرس.");
      router.refresh();
    } catch (err) {
      error(err instanceof Error ? err.message : "معرفناش نحفظ رابط الفيديو.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="px-4 pb-3 text-xs">
      <summary className="w-fit cursor-pointer py-1 font-medium text-brand-600">
        {savedId ? "يوتيوب مربوط • تعديل الرابط" : "إضافة رابط يوتيوب"}
      </summary>
      <form className="mt-2 space-y-2" onSubmit={(event) => { event.preventDefault(); void save(link.trim()); }}>
        <label className="block font-medium text-foreground" htmlFor={inputId}>رابط فيديو الدرس على يوتيوب</label>
        <p id={`${inputId}-help`} className="text-muted-foreground">
          ارفع الفيديو كـ «غير مدرج» وفعّل السماح بالتضمين. أي حد معاه الرابط ممكن يفتحه، فاستخدمه للكورس المجاني بس.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            id={inputId}
            aria-describedby={`${inputId}-help`}
            dir="ltr"
            inputMode="url"
            maxLength={500}
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="https://youtu.be/…"
            disabled={saving}
            className="h-8 flex-1 min-w-40"
          />
          <Button type="submit" size="sm" disabled={saving || !link.trim() || link.trim() === getLink(savedId)}>
            {saving ? "بيحفظ…" : "احفظ الرابط"}
          </Button>
          {savedId && (
            <Button type="button" variant="ghost" size="sm" onClick={() => void save(null)} disabled={saving}>
              شيل الرابط
            </Button>
          )}
        </div>
      </form>
    </details>
  );
}
