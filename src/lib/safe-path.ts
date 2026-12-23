/** بيقبل مسار جوه الموقع بس، عشان محدش يستغل callbackUrl ويودّي الطالب لموقع تاني */
export function safePath(value: string | null | undefined, fallback: string) {
  if (!value) return fallback;
  try {
    const url = new URL(value, "https://ameen.academy");
    return url.origin === "https://ameen.academy" && /^\/(?![/\\])/.test(value) ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}
