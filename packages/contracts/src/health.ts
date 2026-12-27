import { z } from 'zod';

const CheckSchema = z.enum(['up', 'down']);

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checks: z.object({ postgres: CheckSchema, redis: CheckSchema }),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
