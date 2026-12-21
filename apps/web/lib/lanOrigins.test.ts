import { describe, expect, it } from "vitest";
import { buildLanOrigins, pickLanAddresses } from "./lanOrigins";

describe("pickLanAddresses", () => {
  it("prefers Wi-Fi/Ethernet private IPv4 addresses and ignores virtual bridges", () => {
    const ips = pickLanAddresses({
      lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
      docker0: [{ address: "172.17.0.1", family: "IPv4", internal: false }],
      "br-abc123": [{ address: "172.18.0.1", family: "IPv4", internal: false }],
      veth9a1b: [{ address: "172.18.0.5", family: "IPv4", internal: false }],
      wlp3s0: [{ address: "192.168.1.73", family: "IPv4", internal: false }],
      enp0s3: [{ address: "10.0.0.20", family: 4, internal: false }],
    });
    expect(ips).toEqual(["192.168.1.73", "10.0.0.20"]);
  });

  it("drops public, link-local, internal and IPv6 addresses", () => {
    const ips = pickLanAddresses({
      eth0: [
        { address: "8.8.4.4", family: "IPv4", internal: false },
        { address: "169.254.10.2", family: "IPv4", internal: false },
        { address: "fe80::1", family: "IPv6", internal: false },
        { address: "192.168.1.99", family: "IPv4", internal: true },
      ],
      eth1: [{ address: "192.168.50.10", family: "IPv4", internal: false }],
    });
    expect(ips).toEqual(["192.168.50.10"]);
  });

  it("deduplicates repeated addresses", () => {
    expect(
      pickLanAddresses({
        wlan0: [{ address: "192.168.0.9", family: "IPv4", internal: false }],
        eth0: [{ address: "192.168.0.9", family: "IPv4", internal: false }],
      }),
    ).toEqual(["192.168.0.9"]);
  });
});

describe("buildLanOrigins", () => {
  it("formats origins with the serving port and protocol", () => {
    expect(buildLanOrigins(["192.168.1.73"], "http", "3000")).toEqual(["http://192.168.1.73:3000"]);
    expect(buildLanOrigins(["192.168.1.73"], "https", "443")).toEqual(["https://192.168.1.73"]);
    expect(buildLanOrigins(["10.0.0.5"], "http", null)).toEqual(["http://10.0.0.5"]);
  });
});
