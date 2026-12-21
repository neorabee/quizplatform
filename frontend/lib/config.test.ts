import { describe, expect, it } from "vitest";
import { resolveServerUrl } from "./config";

describe("resolveServerUrl", () => {
  it("swaps a loopback API host for the LAN hostname serving the page", () => {
    expect(resolveServerUrl("http://localhost:4000", "192.168.1.73")).toBe(
      "http://192.168.1.73:4000",
    );
    expect(resolveServerUrl("http://127.0.0.1:4000/", "quizbox.local")).toBe(
      "http://quizbox.local:4000",
    );
  });

  it("keeps localhost when the page itself is opened on localhost", () => {
    expect(resolveServerUrl("http://localhost:4000", "localhost")).toBe("http://localhost:4000");
    expect(resolveServerUrl("http://localhost:4000", "127.0.0.1")).toBe("http://localhost:4000");
    expect(resolveServerUrl("http://localhost:4000", null)).toBe("http://localhost:4000");
  });

  it("does not rewrite an explicit non-loopback server URL", () => {
    expect(resolveServerUrl("https://api.quiz.example", "192.168.1.73")).toBe(
      "https://api.quiz.example",
    );
  });

  it("trims trailing slashes", () => {
    expect(resolveServerUrl("http://localhost:4000///", "192.168.1.73")).toBe(
      "http://192.168.1.73:4000",
    );
  });
});
