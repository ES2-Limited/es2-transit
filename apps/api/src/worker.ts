import pino from 'pino';
import Redis from 'ioredis';
import { loadEnv } from './env';

async function bootstrapWorker(): Promise<void> {
  const env = loadEnv();
  const logger = pino({ level: env.LOG_LEVEL, name: 'es2-worker' });
  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });

  await redis.ping();
  logger.info(
    { appEnv: env.APP_ENV },
    'Worker connected to Redis and ready (no queues registered yet).',
  );

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down worker gracefully.');
    await redis.quit();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void bootstrapWorker();
