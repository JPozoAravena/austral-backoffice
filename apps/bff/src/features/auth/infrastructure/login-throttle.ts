import type { Redis } from 'ioredis';
import type { LoginThrottle } from '../application/ports.js';

const KEY_PREFIX = 'bff:login-attempts:';

// INCR and EXPIRE run as one atomic step. The TTL is also set when a key somehow
// has none (TTL < 0), so a counter can never outlive its window.
const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return count
`;

export function createRedisLoginThrottle(
  redis: Redis,
  maxAttempts: number,
  windowSeconds: number,
): LoginThrottle {
  return {
    async attempt(key) {
      const count = await redis.eval(HIT_SCRIPT, 1, KEY_PREFIX + key, windowSeconds);
      return Number(count) <= maxAttempts;
    },
    async reset(key) {
      await redis.del(KEY_PREFIX + key);
    },
  };
}

export function createMemoryLoginThrottle(maxAttempts: number): LoginThrottle {
  const attempts = new Map<string, number>();
  return {
    attempt(key) {
      const count = (attempts.get(key) ?? 0) + 1;
      attempts.set(key, count);
      return Promise.resolve(count <= maxAttempts);
    },
    reset(key) {
      attempts.delete(key);
      return Promise.resolve();
    },
  };
}
