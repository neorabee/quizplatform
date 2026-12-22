import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { TokenBucketLimiter, retryAfterSeconds } from "../rateLimit.js";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export const MAX_UPLOAD_BYTES = 1 * 1024 * 1024;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function detectImageType(bytes: Buffer): { mime: string; ext: string } | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { mime: "image/png", ext: ".png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  const ascii = bytes.subarray(0, 12).toString("ascii");
  if (ascii.startsWith("GIF87a") || ascii.startsWith("GIF89a")) {
    return { mime: "image/gif", ext: ".gif" };
  }
  if (bytes.length >= 12 && ascii.slice(0, 4) === "RIFF" && ascii.slice(8, 12) === "WEBP") {
    return { mime: "image/webp", ext: ".webp" };
  }
  return null;
}

export function defaultUploadsDir(): string {
  // Resolves to backend/uploads from both src/http/ and dist/http/
  const configured = process.env.UPLOADS_DIR;
  if (configured && configured.trim().length > 0) {
    return path.resolve(process.cwd(), configured);
  }
  return path.resolve(fileURLToPath(new URL("../../uploads", import.meta.url)));
}

export async function registerUploadRoutes(
  app: FastifyInstance,
  uploadsDir: string = defaultUploadsDir(),
): Promise<string> {
  const resolvedUploadsDir = path.resolve(uploadsDir);
  mkdirSync(resolvedUploadsDir, { recursive: true });

  const uploadLimiter = new TokenBucketLimiter({
    capacity: 10,
    refillPerSecond: 10 / 60,
  });

  await app.register(multipart, {
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  });

  await app.register(fastifyStatic, {
    root: resolvedUploadsDir,
    prefix: "/uploads/",
    decorateReply: false,
    setHeaders: (reply) => {
      reply.header("X-Content-Type-Options", "nosniff");
      reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
      reply.header("Cross-Origin-Resource-Policy", "cross-origin");
      reply.header("Cache-Control", "public, max-age=31536000, immutable");
    },
  });

  app.post("/uploads", async (request, reply) => {
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const decision = uploadLimiter.consume(`upload:${ip}`);
    if (!decision.allowed) {
      return reply
        .header("Retry-After", String(retryAfterSeconds(decision.retryAfterMs)))
        .code(429)
        .send({
          code: "rate_limited",
          message: "Too many uploads right now. Wait a moment and try again.",
        });
    }

    let data;
    try {
      data = await request.file();
    } catch {
      return reply.code(400).send({
        code: "invalid_upload",
        message: "Send an image file in the 'file' field.",
      });
    }

    if (!data) {
      return reply.code(400).send({
        code: "invalid_upload",
        message: "No file received.",
      });
    }

    const declaredExt = ALLOWED_IMAGE_TYPES[data.mimetype];
    if (!declaredExt) {
      data.file.resume();
      return reply.code(415).send({
        code: "unsupported_type",
        message: "Upload a PNG, JPG, WEBP, or GIF image.",
      });
    }

    let bytes: Buffer;
    try {
      bytes = await data.toBuffer();
    } catch (err) {
      const code = (err as { code?: string }).code;
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (code === "FST_REQ_FILE_TOO_LARGE" || statusCode === 413 || data.file.truncated) {
        return reply.code(413).send({
          code: "file_too_large",
          message: "That image is over the 1MB limit.",
        });
      }
      return reply.code(400).send({
        code: "invalid_upload",
        message: "Couldn't read that image. Try again?",
      });
    }

    if (bytes.length > MAX_UPLOAD_BYTES) {
      return reply.code(413).send({
        code: "file_too_large",
        message: "That image is over the 1MB limit.",
      });
    }

    const detected = detectImageType(bytes);
    if (!detected) {
      return reply.code(415).send({
        code: "unsupported_type",
        message: "That file isn't a valid PNG, JPG, WEBP, or GIF image.",
      });
    }

    const filename = `img_${randomUUID().slice(0, 12)}${detected.ext}`;
    const dest = path.join(resolvedUploadsDir, filename);

    try {
      await writeFile(dest, bytes, { flag: "wx" });
    } catch {
      await unlink(dest).catch(() => undefined);
      return reply.code(500).send({
        code: "upload_failed",
        message: "Couldn't save that image. Try again?",
      });
    }

    return reply.code(201).send({ url: `/uploads/${filename}` });
  });

  return resolvedUploadsDir;
}
