import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { PrismaClient } from '@es2/db';
import type Redis from 'ioredis';

export const PRISMA_TOKEN = Symbol('PRISMA_TOKEN');
export const REDIS_TOKEN = Symbol('REDIS_TOKEN');

interface HealthResponse {
  status: 'ok' | 'degraded';
  checks: {
    postgres: 'up' | 'down';
    redis: 'up' | 'down';
  };
}

@Controller('health')
export class HealthController {
  constructor(
    @Inject(PRISMA_TOKEN) private readonly prisma: PrismaClient,
    @Inject(REDIS_TOKEN) private readonly redis: Redis,
  ) {}

  @Get()
  async check(): Promise<HealthResponse> {
    let postgres: 'up' | 'down' = 'down';
    let redis: 'up' | 'down' = 'down';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      postgres = 'up';
    } catch {
      postgres = 'down';
    }

    try {
      const pong = await this.redis.ping();
      redis = pong === 'PONG' ? 'up' : 'down';
    } catch {
      redis = 'down';
    }

    const body: HealthResponse = {
      status: postgres === 'up' && redis === 'up' ? 'ok' : 'degraded',
      checks: { postgres, redis },
    };

    if (body.status !== 'ok') {
      throw new ServiceUnavailableException(body);
    }

    return body;
  }
}
