import { describe, expect, it } from "vitest";
import { isLocalOrPrivateHost, isOriginAllowed, parseAllowedOrigins } from "./origin.js";

describe("CORS origin helpers", () => {
  it("parses comma-separated configured origins", () => {
    expect(parseAllowedOrigins(" http://localhost:3000, https://quiz.example.com ,,")).toEqual([
      "http://localhost:3000",
      "https://quiz.example.com",
    ]);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });

  it("recognizes loopback and private LAN hostnames", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "::1",
      "192.168.1.73",
      "10.0.0.5",
      "172.16.4.2",
      "172.31.255.1",
      "quizbox.local",
      "fe80::1",
      "fd12:3456::1",
    ]) {
      expect(isLocalOrPrivateHost(host)).toBe(true);
    }
    for (const host of [
      "8.8.8.8",
      "172.15.0.1",
      "172.32.0.1",
      "evil.example.com",
      "localhost.evil.com",
    ]) {
      expect(isLocalOrPrivateHost(host)).toBe(false);
    }
  });

  it("allows missing origins, configured origins, and private LAN origins", () => {
    const configured = parseAllowedOrigins("https://quiz.example.com");
    expect(isOriginAllowed(undefined, configured)).toBe(true);
    expect(isOriginAllowed("https://quiz.example.com", configured)).toBe(true);
    expect(isOriginAllowed("http://192.168.1.73:3000", configured)).toBe(true);
    expect(isOriginAllowed("http://localhost:3000", configured)).toBe(true);
  });

  it("rejects public origins that are not configured (including lookalikes)", () => {
    const configured = parseAllowedOrigins("http://localhost:3000");
    expect(isOriginAllowed("https://evil.example.com", configured)).toBe(false);
    expect(isOriginAllowed("http://localhost.evil.com:3000", configured)).toBe(false);
    expect(isOriginAllowed("not a url", configured)).toBe(false);
  });

  it("supports wildcard CORS_ORIGIN", () => {
    expect(isOriginAllowed("https://anything.example", ["*"])).toBe(true);
  });
});
