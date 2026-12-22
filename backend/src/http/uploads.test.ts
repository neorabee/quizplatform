import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServer } from "../index.js";
import { MemoryQuizStore } from "../store/MemoryQuizStore.js";
import { MemoryStore } from "../store/MemoryStore.js";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);

function buildMultipart(
  filename: string,
  mime: string,
  bytes: Buffer,
  boundary = "----quizblasttest",
) {
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([head, bytes, tail]),
  };
}

describe("Uploads API (/uploads + static serving)", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let uploadsDir: string;

  beforeAll(async () => {
    uploadsDir = mkdtempSync(path.join(os.tmpdir(), "quizblast-uploads-"));
    const built = await buildServer({
      quizStore: new MemoryQuizStore(),
      roomStore: new MemoryStore(),
      logger: false,
      gcIntervalMs: 0,
      uploadsDir,
    });
    app = built.app;
  });

  afterAll(async () => {
    await app.close();
    rmSync(uploadsDir, { recursive: true, force: true });
  });

  it("accepts a PNG upload, serves it at /uploads/<file>, and rejects unsupported types", async () => {
    const pngForm = buildMultipart("tiny.png", "image/png", TINY_PNG);
    const res = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: pngForm.headers,
      payload: pngForm.payload,
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { url: string };
    expect(body.url).toMatch(/^\/uploads\/img_[a-z0-9-]+\.png$/);

    const served = await app.inject({ method: "GET", url: body.url });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toContain("image/png");
    expect(served.headers["x-content-type-options"]).toBe("nosniff");
    expect(served.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(served.rawPayload.equals(TINY_PNG)).toBe(true);

    const badForm = buildMultipart("notes.txt", "text/plain", Buffer.from("hello"));
    const bad = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: badForm.headers,
      payload: badForm.payload,
    });
    expect(bad.statusCode).toBe(415);
    expect(bad.json().code).toBe("unsupported_type");
  });

  it("rejects images over the 1MB limit", async () => {
    const huge = Buffer.alloc(1024 * 1024 + 1024, 1);
    const form = buildMultipart("huge.png", "image/png", huge);
    const res = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: form.headers,
      payload: form.payload,
    });
    expect(res.statusCode).toBe(413);
    expect(res.json().code).toBe("file_too_large");
  });

  it("rejects spoofed MIME uploads and rate-limits upload spam", async () => {
    const spoofed = buildMultipart("evil.png", "image/png", Buffer.from("<html>nope</html>"));
    const spoofRes = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: spoofed.headers,
      payload: spoofed.payload,
    });
    expect(spoofRes.statusCode).toBe(415);
    expect(spoofRes.json().code).toBe("unsupported_type");

    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const form = buildMultipart("tiny.png", "image/png", TINY_PNG);
      const res = await app.inject({
        method: "POST",
        url: "/uploads",
        headers: form.headers,
        payload: form.payload,
        remoteAddress: "203.0.113.50",
      });
      statuses.push(res.statusCode);
      if (res.statusCode === 429) {
        expect(res.headers["retry-after"]).toBeDefined();
        break;
      }
    }
    expect(statuses).toContain(429);
    expect(statuses[0]).toBe(201);
  });
});
