import { z } from "zod";

export const APP_NAME = "QuizBlast" as const;

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  timestamp: z.number(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
