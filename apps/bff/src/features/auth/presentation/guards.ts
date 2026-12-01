import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { SessionStore } from '../application/ports.js';
import { isValidCsrfToken } from '../domain/csrf.js';
import type { PublicUser, Role } from '../domain/user.js';

export const SESSION_COOKIE = 'sid';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface AuthContext {
  sessionId: string;
  user: PublicUser;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

export interface Guards {
  authenticate: preHandlerAsyncHookHandler;
  authorize: (...roles: Role[]) => preHandlerAsyncHookHandler;
}

export function createGuards(sessions: SessionStore, csrfSecret: string): Guards {
  const authenticate: preHandlerAsyncHookHandler = async (request, reply) => {
    const sessionId = readSessionId(request);
    const user = sessionId ? await sessions.get(sessionId) : undefined;
    if (!sessionId || !user) return reply.code(401).send({ error: 'unauthorized' });

    request.auth = { sessionId, user };
    if (!SAFE_METHODS.has(request.method) && !hasValidCsrf(request, sessionId, csrfSecret)) {
      return reply.code(403).send({ error: 'invalid_csrf_token' });
    }
  };

  const authorize =
    (...roles: Role[]): preHandlerAsyncHookHandler =>
    async (request, reply) => {
      await authenticate.call(request.server, request, reply);
      if (reply.sent) return;
      if (!request.auth || !roles.includes(request.auth.user.role)) {
        return reply.code(403).send({ error: 'forbidden' });
      }
    };

  return { authenticate, authorize };
}

export function readSessionId(request: FastifyRequest): string | undefined {
  const raw = request.cookies[SESSION_COOKIE];
  if (!raw) return undefined;
  const unsigned = request.unsignCookie(raw);
  return unsigned.valid ? (unsigned.value ?? undefined) : undefined;
}

function hasValidCsrf(request: FastifyRequest, sessionId: string, secret: string): boolean {
  const header = request.headers['x-csrf-token'];
  return typeof header === 'string' && isValidCsrfToken(header, sessionId, secret);
}

export function clearSessionCookie(reply: FastifyReply, secure: boolean): void {
  reply.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'strict', secure });
}
