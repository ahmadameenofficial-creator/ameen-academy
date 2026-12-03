const PRODUCER_HOSTS = new Set(["fcm.googleapis.com", "android.googleapis.com", "web.push.apple.com", "push.services.mozilla.com", "notify.windows.com"]);
const PRODUCER_SUFFIXES = [".push.services.mozilla.com", ".notify.windows.com"];

export function isTrustedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash &&
      (PRODUCER_HOSTS.has(url.hostname) || PRODUCER_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix)));
  } catch {
    return false;
  }
}
