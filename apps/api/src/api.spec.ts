import 'reflect-metadata';
import { Body, Controller, Get, Logger, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { ApiErrorBodySchema } from '@es2/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DomainErrorFilter } from './common/domain-error.filter';
import { requestIdFrom } from './common/request-id';
import { HealthController, PRISMA_TOKEN, REDIS_TOKEN } from './health.controller';

const prisma = { $queryRaw: vi.fn() };
const redis = { ping: vi.fn() };

@Controller('boom')
class BoomController {
  @Get()
  boom(): never {
    throw new Error('duplicate value 08031234567');
  }

  @Post()
  echo(@Body() body: unknown): unknown {
    return body;
  }
}

class TestModule {}

describe('API error handling and health', () => {
  let app: NestFastifyApplication;
  const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  beforeAll(async () => {
    app = await NestFactory.create<NestFastifyApplication>(
      {
        module: TestModule,
        controllers: [HealthController, BoomController],
        providers: [
          { provide: PRISMA_TOKEN, useValue: prisma },
          { provide: REDIS_TOKEN, useValue: redis },
        ],
      },
      new FastifyAdapter({ genReqId: requestIdFrom }),
      { logger: false },
    );
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    logged.mockClear();
    prisma.$queryRaw.mockResolvedValue([1]);
    redis.ping.mockResolvedValue('PONG');
  });

  it('reports healthy dependencies', async () => {
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', checks: { postgres: 'up', redis: 'up' } });
  });

  it('says which dependency is down', async () => {
    redis.ping.mockRejectedValue(new Error('down'));
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(503);
    const { error } = ApiErrorBodySchema.parse(res.json());
    expect(error.code).toBe('SERVICE_UNAVAILABLE');
    expect(error.details).toEqual({
      status: 'degraded',
      checks: { postgres: 'up', redis: 'down' },
    });
  });

  it('answers instead of hanging when a dependency never replies', async () => {
    redis.ping.mockReturnValue(new Promise(() => undefined));
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(503);
    expect(res.json().error.details.checks.redis).toBe('down');
  });

  it('logs unexpected errors without leaking their message', async () => {
    const res = await app.inject({ url: '/boom', headers: { 'x-request-id': 'trace-1' } });
    expect(res.statusCode).toBe(500);
    expect(res.json().error).toMatchObject({ code: 'INTERNAL_ERROR', requestId: 'trace-1' });
    expect(logged).toHaveBeenCalledOnce();
    const entry = JSON.stringify(logged.mock.calls);
    expect(entry).toContain('trace-1');
    expect(entry).toContain('api.spec');
    expect(res.body + entry).not.toContain('08031234567');
  });

  it('maps client errors and replaces unsafe request ids', async () => {
    const missing = await app.inject({ url: '/nope', headers: { 'x-request-id': 'a b\tc' } });
    expect(missing.json().error).toMatchObject({
      code: 'NOT_FOUND',
      requestId: expect.stringMatching(/^req_/),
    });
    const badJson = await app.inject({
      method: 'POST',
      url: '/boom',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect(badJson.statusCode).toBe(400);
    expect(badJson.json().error.code).toBe('VALIDATION_FAILED');
    expect(logged).not.toHaveBeenCalled();
  });
});
