import { getServerUrl } from "./config";

/**
 * Resolves server-relative upload paths like `/uploads/img_x.png`
 * against the game server origin; leaves http(s)/data URLs untouched.
 */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith("data:")) {
    return url;
  }
  const path = url.startsWith("/") ? url : `/${url}`;
  return `${getServerUrl()}${path}`;
}
