import type { Redis } from 'ioredis';
import type { LoginThrottle } from '../application/ports.js';

const KEY_PREFIX = 'bff:login-fail:';

export function createRedisLoginThrottle(
  redis: Redis,
  maxFailures: number,
  windowSeconds: number,
): LoginThrottle {
  return {
    async isBlocked(key) {
      const count = await redis.get(KEY_PREFIX + key);
      return count !== null && Number(count) >= maxFailures;
    },
    async recordFailure(key) {
      const count = await redis.incr(KEY_PREFIX + key);
      if (count === 1) await redis.expire(KEY_PREFIX + key, windowSeconds);
    },
    async reset(key) {
      await redis.del(KEY_PREFIX + key);
    },
  };
}

export function createMemoryLoginThrottle(maxFailures: number): LoginThrottle {
  const failures = new Map<string, number>();
  return {
    isBlocked: (key) => Promise.resolve((failures.get(key) ?? 0) >= maxFailures),
    recordFailure(key) {
      failures.set(key, (failures.get(key) ?? 0) + 1);
      return Promise.resolve();
    },
    reset(key) {
      failures.delete(key);
      return Promise.resolve();
    },
  };
}
