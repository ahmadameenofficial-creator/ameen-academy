import { z } from "zod";

export const progressSchema = z.object({
  lessonId: z.string().min(1),
  isCompleted: z.boolean().optional(),
  watchedSeconds: z.number().int().min(0).max(86_400).optional(),
  lastPosition: z.number().int().min(0).max(86_400).optional(),
});

export type ProgressInput = z.infer<typeof progressSchema>;
