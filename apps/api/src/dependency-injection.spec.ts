import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { expect, it } from 'vitest';

@Injectable()
class Dependency {
  readonly name = 'injected';
}

@Injectable()
class Consumer {
  constructor(readonly dependency: Dependency) {}
}

@Module({ providers: [Dependency, Consumer] })
class TestModule {}

it('injects constructor parameters by type, without @Inject()', async () => {
  const app = await NestFactory.createApplicationContext(TestModule, { logger: false });
  expect(app.get(Consumer).dependency.name).toBe('injected');
  await app.close();
});
