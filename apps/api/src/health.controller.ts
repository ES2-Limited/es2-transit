import { Controller, Get, Inject } from '@nestjs/common';
import type { HealthResponse } from '@es2/contracts';
import type { PrismaClient } from '@es2/db';
import type Redis from 'ioredis';
import { DomainError } from './common/domain-error';

export const PRISMA_TOKEN = Symbol('PRISMA_TOKEN');
export const REDIS_TOKEN = Symbol('REDIS_TOKEN');

const PROBE_TIMEOUT_MS = 2_000;

/** Clients queue commands while reconnecting, so a lost dependency hangs rather than fails. */
async function probe(check: () => Promise<unknown>): Promise<'up' | 'down'> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<'down'>((resolve) => {
    timer = setTimeout(() => resolve('down'), PROBE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([check().then(() => 'up' as const), timeout]);
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

@Controller('health')
export class HealthController {
  constructor(
    @Inject(PRISMA_TOKEN) private readonly prisma: PrismaClient,
    @Inject(REDIS_TOKEN) private readonly redis: Redis,
  ) {}

  @Get()
  async check(): Promise<HealthResponse> {
    const [postgres, redis] = await Promise.all([
      probe(() => this.prisma.$queryRaw`SELECT 1`),
      probe(() => this.redis.ping()),
    ]);
    const checks = { postgres, redis };
    if (postgres === 'down' || redis === 'down') {
      throw new DomainError('SERVICE_UNAVAILABLE', 'A dependency is down.', {
        status: 'degraded',
        checks,
      });
    }
    return { status: 'ok', checks };
  }
}
