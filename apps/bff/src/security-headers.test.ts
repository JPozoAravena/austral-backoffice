import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTestApp } from './test-support/test-app.js';

let app: FastifyInstance;

afterEach(() => app.close());

describe('security headers', () => {
  it('sets nosniff, no framing, no referrer and a locked-down CSP', async () => {
    app = await buildTestApp();

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none'",
    );
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('omits HSTS outside production', async () => {
    app = await buildTestApp({ nodeEnv: 'development' });

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.headers['strict-transport-security']).toBeUndefined();
  });

  it('sends HSTS in production', async () => {
    app = await buildTestApp({ nodeEnv: 'production' });

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  });
});
