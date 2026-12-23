import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { PrismaClient } from '@es2/db';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { loadEnv } from './env';
import { HealthController, PRISMA_TOKEN, REDIS_TOKEN } from './health.controller';

const env = loadEnv();
const prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
const redis = new Redis(env.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 1 });

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: env.LOG_LEVEL,
        genReqId: (req) => {
          const header = req.headers['x-request-id'];
          return typeof header === 'string' && header.length > 0 ? header : `req_${randomUUID()}`;
        },
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            '*.phone',
            '*.email',
            '*.password',
            '*.nokName',
            '*.nokPhone',
          ],
          censor: '[REDACTED]',
        },
      },
    }),
  ],
  controllers: [HealthController],
  providers: [
    { provide: PRISMA_TOKEN, useValue: prisma },
    { provide: REDIS_TOKEN, useValue: redis },
  ],
})
export class AppModule implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
  }
}
