import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTestApp } from './test-support/test-app.js';

let app: FastifyInstance;

afterEach(() => app.close());

async function failFiveLoginsWithRotatingForwardedFor(remoteAddress: string) {
  for (let i = 0; i < 5; i += 1) {
    await app.inject({
      method: 'POST',
      url: '/auth/login',
      remoteAddress,
      headers: { 'x-forwarded-for': `198.51.100.${String(i + 1)}` },
      payload: { email: 'analista@austral.test', password: 'wrong-password' },
    });
  }
  return app.inject({
    method: 'POST',
    url: '/auth/login',
    remoteAddress,
    headers: { 'x-forwarded-for': '198.51.100.99' },
    payload: { email: 'analista@austral.test', password: 'wrong-password' },
  });
}

describe('trustProxy', () => {
  it('ignores a spoofed X-Forwarded-For from an untrusted address', async () => {
    app = await buildTestApp({ trustProxy: ['172.28.0.0/24'] });

    const sixth = await failFiveLoginsWithRotatingForwardedFor('203.0.113.7');

    expect(sixth.statusCode).toBe(429);
  });

  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    app = await buildTestApp({ trustProxy: false });

    const sixth = await failFiveLoginsWithRotatingForwardedFor('172.28.0.5');

    expect(sixth.statusCode).toBe(429);
  });

  it('honours X-Forwarded-For only from the trusted proxy, so clients are told apart', async () => {
    app = await buildTestApp({ trustProxy: ['172.28.0.0/24'] });

    const sixth = await failFiveLoginsWithRotatingForwardedFor('172.28.0.5');

    expect(sixth.statusCode).toBe(401);
  });
});
