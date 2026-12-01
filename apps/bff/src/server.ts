import { Redis } from 'ioredis';
import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createAuthService } from './features/auth/application/auth-service.js';
import { argon2Hasher } from './features/auth/infrastructure/argon2-hasher.js';
import { createRedisSessionStore } from './features/auth/infrastructure/redis-session-store.js';
import { createSeedUserRepository } from './features/auth/infrastructure/seed-users.js';
import { createLedgerClient } from './features/ledger/infrastructure/ledger-client.js';

const SESSION_TTL_SECONDS = 8 * 60 * 60;

const env = loadEnv();
const redis = new Redis(env.REDIS_URL);
const users = await createSeedUserRepository(env.SEED_USER_PASSWORD, argon2Hasher);

const app = await buildApp({
  nodeEnv: env.NODE_ENV,
  sessionSecret: env.SESSION_SECRET,
  csrfSecret: env.CSRF_SECRET,
  sessionTtlSeconds: SESSION_TTL_SECONDS,
  auth: await createAuthService(users, argon2Hasher),
  sessions: createRedisSessionStore(redis, SESSION_TTL_SECONDS),
  ledger: createLedgerClient({ baseUrl: env.LEDGER_BASE_URL, apiKey: env.LEDGER_API_KEY }),
  redis,
});

try {
  await app.listen({ port: env.BFF_PORT, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
