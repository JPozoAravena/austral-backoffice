import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { loggerOptions } from './config/logger.js';
import type { AuthService } from './features/auth/application/auth-service.js';
import type { LoginThrottle, SessionStore } from './features/auth/application/ports.js';
import { registerAuthRoutes } from './features/auth/presentation/auth-routes.js';
import { createGuards } from './features/auth/presentation/guards.js';
import type { LedgerClient } from './features/ledger/infrastructure/ledger-client.js';
import { registerLedgerRoutes } from './features/ledger/presentation/ledger-routes.js';

export interface AppDeps {
  nodeEnv: string;
  trustProxy: false | string[];
  sessionSecret: string;
  csrfSecret: string;
  sessionTtlSeconds: number;
  auth: AuthService;
  sessions: SessionStore;
  throttle: LoginThrottle;
  ledger: LedgerClient;
  redis?: Redis;
  /** Test seam: where pino writes. Defaults to stdout. */
  logStream?: { write(line: string): void };
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const logger = loggerOptions(deps.nodeEnv);
  const app = Fastify({
    logger: logger && deps.logStream ? { ...logger, stream: deps.logStream } : logger,
    trustProxy: deps.trustProxy,
  });
  const secureCookies = deps.nodeEnv === 'production';

  // JSON API: nothing it returns should ever be framed, sniffed or rendered. HSTS is
  // production-only so plain-HTTP local development is not pinned to HTTPS.
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
    strictTransportSecurity: secureCookies
      ? { maxAge: 31_536_000, includeSubDomains: true }
      : false,
  });
  await app.register(cookie, { secret: deps.sessionSecret });
  await app.register(rateLimit, { global: false, ...(deps.redis ? { redis: deps.redis } : {}) });
  app.decorateRequest('auth', null);

  const guards = createGuards(deps.sessions, deps.csrfSecret);

  app.get('/health', () => ({ status: 'ok' }));
  registerAuthRoutes(app, {
    auth: deps.auth,
    sessions: deps.sessions,
    throttle: deps.throttle,
    guards,
    csrfSecret: deps.csrfSecret,
    sessionTtlSeconds: deps.sessionTtlSeconds,
    secureCookies,
  });
  registerLedgerRoutes(app, deps.ledger, guards);

  return app;
}
