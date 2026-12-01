import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { createAuthService } from './features/auth/application/auth-service.js';
import { argon2Hasher } from './features/auth/infrastructure/argon2-hasher.js';
import { createMemorySessionStore } from './features/auth/infrastructure/memory-session-store.js';
import { createMemoryLoginThrottle } from './features/auth/infrastructure/login-throttle.js';
import { DEMO_USERS } from './features/auth/infrastructure/seed-users.js';
import type { UserRepository } from './features/auth/application/ports.js';
import type { LedgerClient } from './features/ledger/infrastructure/ledger-client.js';

const PASSWORD = 'correct-horse-battery';
const calls: { path: string; traceparent: string }[] = [];

const ledger: LedgerClient = {
  get(path, traceparent) {
    calls.push({ path, traceparent });
    return Promise.resolve({ status: 200, body: { ok: true } });
  },
};

let app: FastifyInstance;

beforeEach(async () => {
  calls.length = 0;
  const passwordHash = await argon2Hasher.hash(PASSWORD);
  const users: UserRepository = {
    findByEmail: (email) => {
      const demo = DEMO_USERS.find((u) => u.email === email);
      return Promise.resolve(demo && { ...demo, id: `id-${demo.role}`, passwordHash });
    },
  };
  app = await buildApp({
    nodeEnv: 'test',
    sessionSecret: 's'.repeat(32),
    csrfSecret: 'c'.repeat(32),
    sessionTtlSeconds: 3600,
    auth: await createAuthService(users, argon2Hasher),
    sessions: createMemorySessionStore(),
    throttle: createMemoryLoginThrottle(5),
    ledger,
  });
});

afterEach(() => app.close());

async function login(email: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: PASSWORD },
  });
  const cookie = res.cookies.find((c) => c.name === 'sid');
  return {
    res,
    cookieHeader: cookie ? `sid=${cookie.value}` : '',
    csrfToken: res.json<{ csrfToken?: string }>().csrfToken ?? '',
  };
}

describe('GET /health', () => {
  it('responds with status ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });
});

describe('login and logout', () => {
  it('sets an httpOnly SameSite=Strict cookie and returns the user and a CSRF token', async () => {
    const { res } = await login('analista@austral.test');
    const cookie = res.cookies.find((c) => c.name === 'sid');

    expect(res.statusCode).toBe(200);
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
    expect(res.json()).toMatchObject({ user: { role: 'ANALYST' } });
    expect(res.json()).not.toHaveProperty('user.passwordHash');
  });

  it('rejects a wrong password and an unknown email with the same 401', async () => {
    const wrong = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'analista@austral.test', password: 'wrong-password' },
    });
    const unknown = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'nadie@austral.test', password: 'wrong-password' },
    });

    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json()).toEqual(unknown.json());
  });

  it('rejects a malformed body with 400', async () => {
    const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 1 } });
    expect(res.statusCode).toBe(400);
  });

  it('blocks an email after 5 failures without blocking other emails, even with the right password', async () => {
    const attempt = (email: string, password: string) =>
      app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
    for (let i = 0; i < 5; i += 1) await attempt('analista@austral.test', 'wrong-password');

    const blocked = await attempt('analista@austral.test', PASSWORD);
    const other = await attempt('auditor@austral.test', PASSWORD);

    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(other.statusCode).toBe(200);
  });

  it('resets the failure counter after a successful login', async () => {
    const attempt = (password: string) =>
      app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: 'analista@austral.test', password },
      });
    for (let i = 0; i < 4; i += 1) await attempt('wrong-password');
    await attempt(PASSWORD);
    for (let i = 0; i < 4; i += 1) await attempt('wrong-password');

    expect((await attempt(PASSWORD)).statusCode).toBe(200);
  });

  it('issues a new session id on every login and revokes the one presented', async () => {
    const first = await login('analista@austral.test');
    const second = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { cookie: first.cookieHeader },
      payload: { email: 'analista@austral.test', password: PASSWORD },
    });
    const old = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { cookie: first.cookieHeader },
    });

    expect(second.cookies.find((c) => c.name === 'sid')?.value).not.toBe(
      first.cookieHeader.replace('sid=', ''),
    );
    expect(old.statusCode).toBe(401);
  });

  it('returns the session on /auth/me and 401 without one', async () => {
    const { cookieHeader } = await login('auditor@austral.test');
    const ok = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { cookie: cookieHeader },
    });
    const anon = await app.inject({ method: 'GET', url: '/auth/me' });

    expect(ok.json()).toMatchObject({ user: { role: 'AUDITOR' } });
    expect(anon.statusCode).toBe(401);
  });

  it('rejects a tampered session cookie', async () => {
    const { cookieHeader } = await login('analista@austral.test');
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { cookie: `${cookieHeader}x` },
    });
    expect(res.statusCode).toBe(401);
  });

  it('requires CSRF on logout and destroys the session when valid', async () => {
    const { cookieHeader, csrfToken } = await login('analista@austral.test');

    const noToken = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { cookie: cookieHeader },
    });
    const badToken = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { cookie: cookieHeader, 'x-csrf-token': 'nope' },
    });
    const ok = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { cookie: cookieHeader, 'x-csrf-token': csrfToken },
    });
    const after = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { cookie: cookieHeader },
    });

    expect(noToken.statusCode).toBe(403);
    expect(badToken.statusCode).toBe(403);
    expect(ok.statusCode).toBe(204);
    expect(after.statusCode).toBe(401);
  });
});

describe('ledger proxy access control', () => {
  const account = '/api/ledger/accounts/acc_123';
  const report = '/api/ledger/reports/trial-balance';

  it('returns 401 without a session', async () => {
    const res = await app.inject({ method: 'GET', url: account });
    expect(res.statusCode).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['analista@austral.test', account, 200],
    ['operador@austral.test', account, 200],
    ['supervisor@austral.test', report, 200],
    ['auditor@austral.test', report, 200],
    ['analista@austral.test', report, 403],
    ['operador@austral.test', report, 403],
  ])('%s on %s gets %i', async (email, url, status) => {
    const { cookieHeader } = await login(email);
    const res = await app.inject({ method: 'GET', url, headers: { cookie: cookieHeader } });
    expect(res.statusCode).toBe(status);
  });

  it('propagates a valid traceparent and generates one otherwise', async () => {
    const { cookieHeader } = await login('analista@austral.test');
    const incoming = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';

    await app.inject({
      method: 'GET',
      url: account,
      headers: { cookie: cookieHeader, traceparent: incoming },
    });
    await app.inject({
      method: 'GET',
      url: account,
      headers: { cookie: cookieHeader, traceparent: 'garbage' },
    });

    expect(calls[0]?.traceparent).toBe(incoming);
    expect(calls[1]?.traceparent).toMatch(/^00-[\da-f]{32}-[\da-f]{16}-01$/);
  });

  it('rejects invalid ids and query parameters with 400 before calling the ledger', async () => {
    const { cookieHeader } = await login('analista@austral.test');
    const badId = await app.inject({
      method: 'GET',
      url: '/api/ledger/accounts/..%2Fsecrets',
      headers: { cookie: cookieHeader },
    });
    const badLimit = await app.inject({
      method: 'GET',
      url: `${account}/postings?limit=9999`,
      headers: { cookie: cookieHeader },
    });

    expect(badId.statusCode).toBe(400);
    expect(badLimit.statusCode).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('forwards only validated query parameters', async () => {
    const { cookieHeader } = await login('analista@austral.test');
    await app.inject({
      method: 'GET',
      url: `${account}/postings?limit=10&cursor=abc&evil=1`,
      headers: { cookie: cookieHeader },
    });
    expect(calls[0]?.path).toBe('/v1/accounts/acc_123/postings?cursor=abc&limit=10');
  });
});
