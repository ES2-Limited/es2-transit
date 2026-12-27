import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma does not load .env itself when a config file exists. Real env vars take precedence.
const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
});
