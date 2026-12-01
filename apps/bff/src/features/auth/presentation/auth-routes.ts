import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AuthService } from '../application/auth-service.js';
import type { LoginThrottle, SessionStore } from '../application/ports.js';
import { csrfTokenFor } from '../domain/csrf.js';
import { throttleKeys } from '../domain/throttle-key.js';
import { clearSessionCookie, readSessionId, SESSION_COOKIE, type Guards } from './guards.js';

export const LOGIN_LIMITS = { perPair: 5, perEmail: 10 } as const;
export const LOGIN_WINDOW_SECONDS = 15 * 60;

const loginSchema = z.object({
  email: z.string().min(1).max(254),
  password: z.string().min(1).max(256),
});

export interface AuthRoutesDeps {
  auth: AuthService;
  sessions: SessionStore;
  throttle: LoginThrottle;
  guards: Guards;
  csrfSecret: string;
  sessionTtlSeconds: number;
  secureCookies: boolean;
}

export function registerAuthRoutes(app: FastifyInstance, deps: AuthRoutesDeps): void {
  const { auth, sessions, throttle, guards, csrfSecret, sessionTtlSeconds, secureCookies } = deps;

  app.post(
    '/auth/login',
    // Coarse per-IP cap; the per-IP+email attempt throttle below is the precise one.
    { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const body = loginSchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: 'invalid_request' });

      const keys = throttleKeys(request.ip, body.data.email);
      // The attempt is counted atomically before any password work, so concurrent
      // requests cannot slip past the limit.
      if (!(await throttle.attempt(keys))) {
        return reply
          .code(429)
          .header('retry-after', String(LOGIN_WINDOW_SECONDS))
          .send({ error: 'too_many_attempts' });
      }

      const user = await auth.authenticate(body.data.email, body.data.password);
      if (!user) return reply.code(401).send({ error: 'invalid_credentials' });
      await throttle.succeed(keys);

      // A fresh session id on every login prevents session fixation; any session
      // presented with this request is revoked instead of left alive.
      const previousSessionId = readSessionId(request);
      if (previousSessionId) await sessions.destroy(previousSessionId);
      const sessionId = await sessions.create(user);
      void reply.setCookie(SESSION_COOKIE, sessionId, {
        path: '/',
        httpOnly: true,
        sameSite: 'strict',
        secure: secureCookies,
        signed: true,
        maxAge: sessionTtlSeconds,
      });
      return { user, csrfToken: csrfTokenFor(sessionId, csrfSecret) };
    },
  );

  app.get('/auth/me', { preHandler: guards.authenticate }, (request) => {
    const context = request.auth;
    if (!context) throw new Error('auth context missing after authenticate');
    return { user: context.user, csrfToken: csrfTokenFor(context.sessionId, csrfSecret) };
  });

  app.post('/auth/logout', { preHandler: guards.authenticate }, async (request, reply) => {
    if (request.auth) await sessions.destroy(request.auth.sessionId);
    clearSessionCookie(reply, secureCookies);
    return reply.code(204).send();
  });
}
