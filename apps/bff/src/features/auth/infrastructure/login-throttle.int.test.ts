import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { throttleKeys } from '../domain/throttle-key.js';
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
const keysFor = (ip: string, email: string) => throttleKeys(ip, email);

describe('RedisLoginThrottle per IP+email', () => {
  it('allows up to the limit, then refuses, until a successful login clears it', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 2, perEmail: 100 }, 60);
    const keys = keysFor('10.0.0.1', 'pair@austral.test');

    expect(await throttle.attempt(keys)).toBe(true);
    expect(await throttle.attempt(keys)).toBe(true);
    expect(await throttle.attempt(keys)).toBe(false);

    await throttle.succeed(keys);
    expect(await throttle.attempt(keys)).toBe(true);
  });

  it('never lets 10 simultaneous attempts exceed the limit of 5', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 5, perEmail: 100 }, 60);
    const keys = keysFor('10.0.0.2', 'race@austral.test');

    const results = await Promise.all(Array.from({ length: 10 }, () => throttle.attempt(keys)));

    expect(results.filter(Boolean)).toHaveLength(5);
  });

  it('always leaves both keys with a TTL', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 5, perEmail: 10 }, 60);
    const keys = keysFor('10.0.0.3', 'ttl@austral.test');

    await throttle.attempt(keys);

    for (const key of [keys.pair, keys.email]) {
      const ttl = await redis.ttl(redisKey(key));
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(60);
    }
  });

  it('restores the TTL on a counter that has none', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 5, perEmail: 10 }, 60);
    const keys = keysFor('10.0.0.4', 'orphan@austral.test');
    await redis.set(redisKey(keys.pair), '3');
    expect(await redis.ttl(redisKey(keys.pair))).toBe(-1);

    await throttle.attempt(keys);

    expect(await redis.ttl(redisKey(keys.pair))).toBeGreaterThan(0);
  });

  it('does not extend the window on later attempts and forgets the key after it', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 1, perEmail: 10 }, 2);
    const keys = keysFor('10.0.0.5', 'window@austral.test');
    await throttle.attempt(keys);
    await sleep(1100);
    await throttle.attempt(keys);
    expect(await redis.ttl(redisKey(keys.pair))).toBeLessThanOrEqual(1);

    await sleep(1500);

    expect(await throttle.attempt(keys)).toBe(true);
  });
});

describe('RedisLoginThrottle per email (password spraying)', () => {
  it('blocks an email across many IPs once the email limit is reached', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 5, perEmail: 3 }, 60);

    for (let i = 1; i <= 3; i += 1) {
      expect(await throttle.attempt(keysFor(`10.1.0.${String(i)}`, 'spray@austral.test'))).toBe(
        true,
      );
    }

    expect(await throttle.attempt(keysFor('10.1.0.99', 'spray@austral.test'))).toBe(false);
    expect(await throttle.attempt(keysFor('10.1.0.99', 'other@austral.test'))).toBe(true);
  });

  it('does not count attempts from an already blocked IP+email against the account', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 2, perEmail: 10 }, 60);
    const keys = keysFor('10.2.0.1', 'noisy@austral.test');

    for (let i = 0; i < 8; i += 1) await throttle.attempt(keys);

    expect(await redis.get(redisKey(keys.email))).toBe('2');
  });

  it('refunds the email counter on success and keeps it from going negative', async () => {
    const throttle = createRedisLoginThrottle(redis, { perPair: 5, perEmail: 10 }, 60);
    const keys = keysFor('10.3.0.1', 'refund@austral.test');

    await throttle.attempt(keys);
    await throttle.attempt(keys);
    await throttle.succeed(keys);
    expect(await redis.get(redisKey(keys.email))).toBe('1');

    await throttle.succeed(keys);
    await throttle.succeed(keys);
    expect(await redis.get(redisKey(keys.email))).toBeNull();
  });
});
