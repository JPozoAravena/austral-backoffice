import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionData } from '../application/ports.js';
import { createRedisLoginThrottle } from './login-throttle.js';
import { createRedisSessionStore } from './redis-session-store.js';

const user: SessionData = {
  id: 'u-1',
  email: 'analista@austral.test',
  name: 'Camila Rojas',
  role: 'ANALYST',
};

let container: StartedRedisContainer;
let redis: Redis;

beforeAll(async () => {
  container = await new RedisContainer('redis:8.8.4-alpine').start();
  redis = new Redis(container.getConnectionUrl());
});

afterAll(async () => {
  redis.disconnect();
  await container.stop();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('RedisSessionStore', () => {
  it('creates a session readable by its id', async () => {
    const store = createRedisSessionStore(redis, 60);
    const id = await store.create(user);

    expect(id.length).toBeGreaterThanOrEqual(43);
    expect(await store.get(id)).toEqual(user);
  });

  it('returns undefined for an unknown id', async () => {
    expect(await createRedisSessionStore(redis, 60).get('missing')).toBeUndefined();
  });

  it('expires the session after its TTL', async () => {
    const store = createRedisSessionStore(redis, 1);
    const id = await store.create(user);
    expect(await store.get(id)).toEqual(user);

    await sleep(1500);

    expect(await store.get(id)).toBeUndefined();
  });

  it('rotates the id: the new one works and the destroyed one does not', async () => {
    const store = createRedisSessionStore(redis, 60);
    const oldId = await store.create(user);

    await store.destroy(oldId);
    const newId = await store.create(user);

    expect(newId).not.toBe(oldId);
    expect(await store.get(oldId)).toBeUndefined();
    expect(await store.get(newId)).toEqual(user);
  });

  it('ignores corrupted entries instead of trusting them', async () => {
    await redis.set('bff:session:bad', JSON.stringify({ id: 'u-1', role: 'ROOT' }));
    expect(await createRedisSessionStore(redis, 60).get('bad')).toBeUndefined();
  });
});

describe('RedisLoginThrottle', () => {
  it('blocks after the max failures, resets, and expires with the window', async () => {
    const throttle = createRedisLoginThrottle(redis, 2, 1);

    await throttle.recordFailure('k1');
    expect(await throttle.isBlocked('k1')).toBe(false);
    await throttle.recordFailure('k1');
    expect(await throttle.isBlocked('k1')).toBe(true);

    await throttle.reset('k1');
    expect(await throttle.isBlocked('k1')).toBe(false);

    await throttle.recordFailure('k2');
    await throttle.recordFailure('k2');
    await sleep(1500);
    expect(await throttle.isBlocked('k2')).toBe(false);
  });
});
