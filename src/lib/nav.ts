/** Where the app home lives (the landing page is at "/"). */
export const APP_HOME = "/home";

/**
 * A `?next=` value we may redirect to: a same-site path starting with a single "/".
 * Rejects "//host", "/\host", schemes and control characters; never back to /signin itself.
 */
export function safeNext(raw: string | null | undefined, fallback: string = APP_HOME): string {
  if (!raw || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  if (raw === "/signin" || raw.startsWith("/signin?") || raw.startsWith("/signin/")) return fallback;
  return raw;
}

/** /signin link that comes back to `next` afterwards. */
export function signinHref(next: string): string {
  const n = safeNext(next);
  return n === APP_HOME ? "/signin" : `/signin?next=${encodeURIComponent(n)}`;
}
