import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AuthService } from '../application/auth-service.js';
import type { SessionStore } from '../application/ports.js';
import { csrfTokenFor } from '../domain/csrf.js';
import { clearSessionCookie, SESSION_COOKIE, type Guards } from './guards.js';

const loginSchema = z.object({
  email: z.string().min(1).max(254),
  password: z.string().min(1).max(256),
});

export interface AuthRoutesDeps {
  auth: AuthService;
  sessions: SessionStore;
  guards: Guards;
  csrfSecret: string;
  sessionTtlSeconds: number;
  secureCookies: boolean;
}

export function registerAuthRoutes(app: FastifyInstance, deps: AuthRoutesDeps): void {
  const { auth, sessions, guards, csrfSecret, sessionTtlSeconds, secureCookies } = deps;

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const body = loginSchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: 'invalid_request' });

      const user = await auth.authenticate(body.data.email, body.data.password);
      if (!user) return reply.code(401).send({ error: 'invalid_credentials' });

      // A fresh session id on every login prevents session fixation.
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
