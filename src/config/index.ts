import { z } from 'zod';
import dotenv from 'dotenv';
import type { AppConfig } from '../types/index.js';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  EXTERNAL_API_URL: z.string().url(),
  API_KEY: z.string().min(1, 'API_KEY is required'),
  POLLING_INTERVAL_SECONDS: z.coerce.number().int().positive().default(30),
});

/**
 * Loads and validates environment variables.
 * Exits the process with error details if validation fails.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    console.error('❌ Invalid environment variables:');
    console.error(parsed.error.format());
    process.exit(1);
  }

  return {
    port: parsed.data.PORT,
    externalApiUrl: parsed.data.EXTERNAL_API_URL,
    apiKey: parsed.data.API_KEY,
    pollingIntervalSeconds: parsed.data.POLLING_INTERVAL_SECONDS,
  };
}
