import type { Redis } from 'ioredis';
import type { LoginThrottle } from '../application/ports.js';
import type { ThrottleKeys } from '../domain/throttle-key.js';

const KEY_PREFIX = 'bff:login-attempts:';

export interface ThrottleLimits {
  perPair: number;
  perEmail: number;
}

// Counts the attempt on both keys in one atomic step. INCR and EXPIRE are not
// separable, and the TTL is restored if a key somehow has none, so a counter
// can never outlive its window. A pair that is already blocked does not touch
// the email counter, so one noisy client cannot lock an account for everyone.
const ATTEMPT_SCRIPT = `
local function hit(key)
  local count = redis.call('INCR', key)
  if count == 1 or redis.call('TTL', key) < 0 then
    redis.call('EXPIRE', key, tonumber(ARGV[1]))
  end
  return count
end
if hit(KEYS[1]) > tonumber(ARGV[2]) then return 0 end
if hit(KEYS[2]) > tonumber(ARGV[3]) then return 0 end
return 1
`;

// A successful login clears its pair and refunds its own attempt on the email counter.
const SUCCEED_SCRIPT = `
redis.call('DEL', KEYS[1])
if redis.call('DECR', KEYS[2]) <= 0 then redis.call('DEL', KEYS[2]) end
return 1
`;

export function createRedisLoginThrottle(
  redis: Redis,
  limits: ThrottleLimits,
  windowSeconds: number,
): LoginThrottle {
  return {
    async attempt(keys) {
      const allowed = await redis.eval(
        ATTEMPT_SCRIPT,
        2,
        KEY_PREFIX + keys.pair,
        KEY_PREFIX + keys.email,
        windowSeconds,
        limits.perPair,
        limits.perEmail,
      );
      return Number(allowed) === 1;
    },
    async succeed(keys) {
      await redis.eval(SUCCEED_SCRIPT, 2, KEY_PREFIX + keys.pair, KEY_PREFIX + keys.email);
    },
  };
}

export function createMemoryLoginThrottle(limits: ThrottleLimits): LoginThrottle {
  const counts = new Map<string, number>();
  const hit = (key: string): number => {
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count;
  };
  return {
    attempt(keys: ThrottleKeys) {
      if (hit(keys.pair) > limits.perPair) return Promise.resolve(false);
      return Promise.resolve(hit(keys.email) <= limits.perEmail);
    },
    succeed(keys: ThrottleKeys) {
      counts.delete(keys.pair);
      counts.set(keys.email, Math.max(0, (counts.get(keys.email) ?? 0) - 1));
      return Promise.resolve();
    },
  };
}
