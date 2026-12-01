import { randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { ROLES } from '../domain/user.js';
import type { SessionStore } from '../application/ports.js';

const KEY_PREFIX = 'bff:session:';

const sessionSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(ROLES),
});

export function newSessionId(): string {
  return randomBytes(32).toString('base64url');
}

export function createRedisSessionStore(redis: Redis, ttlSeconds: number): SessionStore {
  return {
    async create(data) {
      const sessionId = newSessionId();
      await redis.set(KEY_PREFIX + sessionId, JSON.stringify(data), 'EX', ttlSeconds);
      return sessionId;
    },
    async get(sessionId) {
      const raw = await redis.get(KEY_PREFIX + sessionId);
      if (raw === null) return undefined;
      const parsed = sessionSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : undefined;
    },
    async destroy(sessionId) {
      await redis.del(KEY_PREFIX + sessionId);
    },
  };
}
