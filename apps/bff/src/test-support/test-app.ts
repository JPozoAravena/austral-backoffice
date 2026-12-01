import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp, type AppDeps } from '../app.js';
import { createAuthService } from '../features/auth/application/auth-service.js';
import type { UserRepository } from '../features/auth/application/ports.js';
import { argon2Hasher } from '../features/auth/infrastructure/argon2-hasher.js';
import { createMemoryLoginThrottle } from '../features/auth/infrastructure/login-throttle.js';
import { createMemorySessionStore } from '../features/auth/infrastructure/memory-session-store.js';
import { DEMO_USERS } from '../features/auth/infrastructure/seed-users.js';
import type { LedgerClient } from '../features/ledger/infrastructure/ledger-client.js';

// Random per run so no password literal lives in the source.
export const PASSWORD = randomBytes(18).toString('base64url');

export interface LedgerCall {
  path: string;
  traceparent: string;
}

export async function buildTestApp(
  overrides: Partial<AppDeps> = {},
  ledgerCalls: LedgerCall[] = [],
): Promise<FastifyInstance> {
  const passwordHash = await argon2Hasher.hash(PASSWORD);
  const users: UserRepository = {
    findByEmail: (email) => {
      const demo = DEMO_USERS.find((u) => u.email === email);
      return Promise.resolve(demo && { ...demo, id: `id-${demo.role}`, passwordHash });
    },
  };
  const ledger: LedgerClient = {
    get(path, traceparent) {
      ledgerCalls.push({ path, traceparent });
      return Promise.resolve({ status: 200, body: { ok: true } });
    },
  };

  return buildApp({
    nodeEnv: 'test',
    trustProxy: false,
    sessionSecret: 's'.repeat(32),
    csrfSecret: 'c'.repeat(32),
    sessionTtlSeconds: 3600,
    auth: await createAuthService(users, argon2Hasher),
    sessions: createMemorySessionStore(),
    throttle: createMemoryLoginThrottle({ perPair: 5, perEmail: 10 }),
    ledger,
    ...overrides,
  });
}
