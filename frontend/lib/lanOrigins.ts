export interface NetworkInterfaceAddressLike {
  address: string;
  family: string | number;
  internal: boolean;
}

export type NetworkInterfacesLike = Record<string, NetworkInterfaceAddressLike[] | undefined>;

const VIRTUAL_INTERFACE =
  /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|utun|zt|tailscale|podman|cni)/i;

function isPrivateIpv4(ip: string): boolean {
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  return false;
}

function interfaceScore(name: string): number {
  if (/^wl|wlan|wifi/i.test(name)) return 0;
  if (/^(en|eth)/i.test(name)) return 1;
  return 2;
}

function ipScore(ip: string): number {
  if (ip.startsWith("192.168.")) return 0;
  if (ip.startsWith("10.")) return 1;
  return 2;
}

/**
 * Returns the machine's private LAN IPv4 addresses, excluding loopback,
 * Docker/VM/virtual bridges and link-local addresses. Wireless/Ethernet
 * interfaces win over unknown virtual adapters so QR codes point phones at
 * the real Wi-Fi/Ethernet address.
 */
export function pickLanAddresses(interfaces: NetworkInterfacesLike): string[] {
  const seen = new Set<string>();
  const candidates: Array<{ ip: string; ifaceScore: number; ipScore: number }> = [];

  for (const [name, addresses] of Object.entries(interfaces)) {
    if (!addresses || VIRTUAL_INTERFACE.test(name)) continue;
    for (const addr of addresses) {
      const isIpv4 = addr.family === "IPv4" || addr.family === 4;
      if (!isIpv4 || addr.internal) continue;
      if (addr.address.startsWith("169.254.") || !isPrivateIpv4(addr.address)) continue;
      if (seen.has(addr.address)) continue;
      seen.add(addr.address);
      candidates.push({
        ip: addr.address,
        ifaceScore: interfaceScore(name),
        ipScore: ipScore(addr.address),
      });
    }
  }

  candidates.sort(
    (a, b) => a.ifaceScore - b.ifaceScore || a.ipScore - b.ipScore || a.ip.localeCompare(b.ip),
  );
  return candidates.map((entry) => entry.ip);
}

export function buildLanOrigins(
  addresses: string[],
  protocol: string,
  port: string | null,
): string[] {
  const cleanProtocol = protocol === "https" ? "https" : "http";
  const suffix = port && port !== "80" && port !== "443" ? `:${port}` : "";
  return addresses.map((ip) => `${cleanProtocol}://${ip}${suffix}`);
}
