import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/**
 * Loads only NEXT_PUBLIC_* values from the repo-root .env. Server secrets such as
 * DATABASE_URL must never reach the Next.js apps (Guardrail B2). Real env vars win.
 */
export function loadPublicEnv(envPath = '../../.env') {
  if (!existsSync(envPath)) return;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(envPath, 'utf8')))) {
    if (key.startsWith('NEXT_PUBLIC_')) process.env[key] ??= value;
  }
}
