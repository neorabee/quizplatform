import { randomUUID } from "node:crypto";
import { createWriteStream, mkdirSync } from "node:fs";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import type { FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export function defaultUploadsDir(): string {
  // Resolves to apps/server/uploads from both src/http/ and dist/http/
  return (
    process.env.UPLOADS_DIR ??
    path.resolve(fileURLToPath(new URL("../../uploads", import.meta.url)))
  );
}

export async function registerUploadRoutes(
  app: FastifyInstance,
  uploadsDir: string = defaultUploadsDir(),
): Promise<string> {
  mkdirSync(uploadsDir, { recursive: true });

  await app.register(multipart, {
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  });

  await app.register(fastifyStatic, {
    root: uploadsDir,
    prefix: "/uploads/",
    decorateReply: false,
  });

  app.post("/uploads", async (request, reply) => {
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

    const ext = ALLOWED_IMAGE_TYPES[data.mimetype];
    if (!ext) {
      data.file.resume();
      return reply.code(415).send({
        code: "unsupported_type",
        message: "Upload a PNG, JPG, WEBP, or GIF image.",
      });
    }

    const filename = `img_${randomUUID().slice(0, 12)}${ext}`;
    const dest = path.join(uploadsDir, filename);

    try {
      await pipeline(data.file, createWriteStream(dest));
    } catch {
      await unlink(dest).catch(() => undefined);
      return reply.code(413).send({
        code: "file_too_large",
        message: "That image is over the 4MB limit.",
      });
    }

    if (data.file.truncated) {
      await unlink(dest).catch(() => undefined);
      return reply.code(413).send({
        code: "file_too_large",
        message: "That image is over the 4MB limit.",
      });
    }

    return reply.code(201).send({ url: `/uploads/${filename}` });
  });

  return uploadsDir;
}
