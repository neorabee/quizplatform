const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * True for loopback and home/office Wi-Fi addresses (RFC 1918, link-local, mDNS).
 * These are the hostnames a phone on the same LAN uses to reach a self-hosted room.
 */
export function isLocalOrPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  if (LOCAL_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".local")) return true;
  if (host.endsWith(".lan")) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  // IPv6 link-local (fe80::/10) and unique local addresses (fc00::/7).
  if (/^fe[89ab][0-9a-f]:/i.test(host)) return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(host)) return true;
  return false;
}

/**
 * Explicit CORS_ORIGIN entries always win. On top of that, localhost and private
 * LAN origins are allowed so a phone joining via http://192.168.x.x:3000 works
 * with the default single-machine setup (public domains still need CORS_ORIGIN).
 */
export function isOriginAllowed(
  origin: string | undefined | null,
  allowedOrigins: string[],
): boolean {
  if (!origin) return true;
  if (allowedOrigins.includes("*")) return true;
  if (allowedOrigins.includes(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return isLocalOrPrivateHost(url.hostname);
  } catch {
    return false;
  }
}
