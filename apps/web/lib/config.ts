const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

function isLoopback(hostname: string): boolean {
  return LOOPBACK_HOSTNAMES.has(hostname.trim().toLowerCase());
}

/**
 * A build-time NEXT_PUBLIC_SERVER_URL of http://localhost:4000 works on the
 * host machine but points phones at themselves. When the web app is opened via
 * a LAN IP (e.g. http://192.168.1.73:3000), swap the loopback hostname for the
 * page's hostname so phones reach the API/socket server on the same machine.
 */
export function resolveServerUrl(configured: string, pageHostname: string | null): string {
  const trimmed = configured.replace(/\/+$/, "");
  if (!pageHostname || isLoopback(pageHostname)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (!isLoopback(url.hostname)) return trimmed;
    url.hostname = pageHostname;
    return url.toString().replace(/\/$/, "");
  } catch {
    return trimmed;
  }
}

export function getServerUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";
  if (typeof window === "undefined") return configured.replace(/\/+$/, "");
  return resolveServerUrl(configured, window.location.hostname);
}

export function getPublicWebUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_PUBLIC_URL?.trim();
  if (!configured) return null;
  return configured.replace(/\/+$/, "");
}
