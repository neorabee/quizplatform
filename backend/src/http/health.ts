import type { FastifyInstance } from "fastify";
import { APP_NAME, HealthResponseSchema } from "@quizblast/shared";

export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async () => {
    return HealthResponseSchema.parse({
      status: "ok",
      service: APP_NAME,
      timestamp: Date.now(),
    });
  });
}
