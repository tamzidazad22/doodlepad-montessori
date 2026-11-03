/** Where links in emails point. Set NEXT_PUBLIC_SITE_URL in production; the request origin is the fallback. */
export function siteOrigin(requestOrigin: string) {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') || requestOrigin
}
