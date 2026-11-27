/**
 * URL of an analytics event without query string and fragment (M4-01/M4-02,
 * DECISIONS §2.22 decision 8). The auth confirm route carries a token in its
 * URL (`/{locale}/auth/confirm?token_hash=…&type=…`) and a download or login
 * return path may carry a `next` parameter, so neither Vercel Web Analytics
 * nor Speed Insights may ever receive a query string. Pure and total: any
 * input gives a string without `?` and `#`.
 */
export function stripUrl(url: string): string {
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

/** Applies `stripUrl` to an analytics event, keeping every other field. */
export function stripEventUrl<T extends { url: string }>(event: T): T {
  return { ...event, url: stripUrl(event.url) };
}
