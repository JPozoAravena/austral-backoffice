import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRedisLoginThrottle } from './login-throttle.js';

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
const redisKey = (key: string) => `bff:login-attempts:${key}`;

describe('RedisLoginThrottle', () => {
  it('allows up to the limit, then refuses, until reset', async () => {
    const throttle = createRedisLoginThrottle(redis, 2, 60);

    expect(await throttle.attempt('seq')).toBe(true);
    expect(await throttle.attempt('seq')).toBe(true);
    expect(await throttle.attempt('seq')).toBe(false);

    await throttle.reset('seq');
    expect(await throttle.attempt('seq')).toBe(true);
  });

  it('never lets 10 simultaneous attempts exceed the limit of 5', async () => {
    const throttle = createRedisLoginThrottle(redis, 5, 60);

    const results = await Promise.all(Array.from({ length: 10 }, () => throttle.attempt('race')));

    expect(results.filter(Boolean)).toHaveLength(5);
  });

  it('always leaves the key with a TTL', async () => {
    const throttle = createRedisLoginThrottle(redis, 5, 60);

    await throttle.attempt('ttl');
    const ttl = await redis.ttl(redisKey('ttl'));

    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
  });

  it('restores the TTL on a counter that has none', async () => {
    const throttle = createRedisLoginThrottle(redis, 5, 60);
    await redis.set(redisKey('orphan'), '3');
    expect(await redis.ttl(redisKey('orphan'))).toBe(-1);

    await throttle.attempt('orphan');

    expect(await redis.ttl(redisKey('orphan'))).toBeGreaterThan(0);
  });

  it('does not extend the window on later attempts and forgets the key after it', async () => {
    const throttle = createRedisLoginThrottle(redis, 1, 2);
    await throttle.attempt('window');
    await sleep(1100);
    await throttle.attempt('window');
    expect(await redis.ttl(redisKey('window'))).toBeLessThanOrEqual(1);

    await sleep(1500);

    expect(await throttle.attempt('window')).toBe(true);
  });
});
