export const YOUTUBE_FREE_COURSE_SLUG = "free-design-roadmap-2026";
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const PRIVACY_HOSTS = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);

export function allowsYouTubeLesson(course: {slug: string; price: number}) {
  return course.slug === YOUTUBE_FREE_COURSE_SLUG && course.price === 0;
}

export function readYouTubeVideoId(value: string): string | null {
  const trimmed = value.trim();
  if (VIDEO_ID.test(trimmed)) return trimmed;
  if (trimmed.length > 500) return null;
  let url: URL;
  try { url = new URL(trimmed); } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  let id: string | null = null;
  if (url.hostname === "youtu.be") {
    id = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (url.pathname === "/watch" && url.searchParams.getAll("v").length === 1) {
      id = url.searchParams.get("v");
    } else {
      id = /^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
    }
  } else if (PRIVACY_HOSTS.has(url.hostname)) {
    id = /^\/embed\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

export function youtubeLessonLinks(id: string | null, startSeconds: number) {
  if (!id || !VIDEO_ID.test(id)) return null;
  const start = Number.isFinite(startSeconds) && startSeconds > 0 ? Math.floor(startSeconds) : 0;
  return {
    embed: `https://www.youtube-nocookie.com/embed/${id}?rel=0${start ? `&start=${start}` : ""}`,
    watch: `https://www.youtube.com/watch?v=${id}`,
  };
}
