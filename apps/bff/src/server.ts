import { Redis } from 'ioredis';
import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDatabase } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { createAuthService } from './features/auth/application/auth-service.js';
import { argon2Hasher } from './features/auth/infrastructure/argon2-hasher.js';
import { createRedisLoginThrottle } from './features/auth/infrastructure/login-throttle.js';
import { createPgUserRepository } from './features/auth/infrastructure/pg-user-repository.js';
import { createRedisSessionStore } from './features/auth/infrastructure/redis-session-store.js';
import {
  LOGIN_MAX_ATTEMPTS,
  LOGIN_WINDOW_SECONDS,
} from './features/auth/presentation/auth-routes.js';
import { createLedgerClient } from './features/ledger/infrastructure/ledger-client.js';

const SESSION_TTL_SECONDS = 8 * 60 * 60;

const env = loadEnv();
const redis = new Redis(env.REDIS_URL);
const { db } = createDatabase(env.DATABASE_URL);
await runMigrations(db);

const app = await buildApp({
  nodeEnv: env.NODE_ENV,
  trustProxy: env.TRUST_PROXY,
  sessionSecret: env.SESSION_SECRET,
  csrfSecret: env.CSRF_SECRET,
  sessionTtlSeconds: SESSION_TTL_SECONDS,
  auth: await createAuthService(createPgUserRepository(db), argon2Hasher),
  sessions: createRedisSessionStore(redis, SESSION_TTL_SECONDS),
  throttle: createRedisLoginThrottle(redis, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_SECONDS),
  ledger: createLedgerClient({ baseUrl: env.LEDGER_BASE_URL, apiKey: env.LEDGER_API_KEY }),
  redis,
});

try {
  await app.listen({ port: env.BFF_PORT, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
