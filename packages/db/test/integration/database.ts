import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GenericContainer, Wait } from 'testcontainers';

const packageDir = fileURLToPath(new URL('../..', import.meta.url));
const initDir = fileURLToPath(new URL('../../../../infra/postgres/init', import.meta.url));

/**
 * Throwaway Postgres 16 with the project's real role script. Always a new container on a
 * random port, never DATABASE_URL: append-only rows could not be cleaned up afterwards.
 */
export async function startDatabase() {
  const container = await new GenericContainer('postgres:16-alpine')
    .withEnvironment({ POSTGRES_PASSWORD: 'test', POSTGRES_DB: 'es2_transit' })
    .withCopyDirectoriesToContainer([{ source: initDir, target: '/docker-entrypoint-initdb.d' }])
    .withExposedPorts(5432)
    // Postgres restarts once after running the init scripts.
    .withWaitStrategy(Wait.forLogMessage(/ready to accept connections/, 2))
    .start();

  const url = (role: string) =>
    `postgresql://${role}:${role}@${container.getHost()}:${container.getMappedPort(5432)}/es2_transit`;
  const env = {
    ...process.env,
    APP_ENV: 'local',
    DATABASE_URL: url('app_rw'),
    DATABASE_MIGRATION_URL: url('app_owner'),
    SEED_SUPERADMIN_EMAIL: 'admin@example.com',
    SEED_SUPERADMIN_PASSWORD: 'integration-test-only',
  };
  const run = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) =>
    execFileSync('pnpm', ['exec', ...args], {
      cwd: packageDir,
      env: { ...env, ...extraEnv },
      encoding: 'utf8',
      stdio: 'pipe',
    });

  return { url: env.DATABASE_URL, run, stop: () => container.stop() };
}
