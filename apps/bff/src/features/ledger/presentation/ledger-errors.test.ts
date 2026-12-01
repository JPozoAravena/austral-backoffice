import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTestApp, PASSWORD } from '../../../test-support/test-app.js';
import type { LedgerClient } from '../infrastructure/ledger-client.js';

const TRACE_ID = '0af7651916cd43dd8448eb211c80319c';
const TRACEPARENT = `00-${TRACE_ID}-b7ad6b7169203331-01`;

let app: FastifyInstance;
const logLines: string[] = [];

afterEach(async () => {
  logLines.length = 0;
  await app.close();
});

async function getAccount(ledger: LedgerClient) {
  app = await buildTestApp({
    nodeEnv: 'development',
    ledger,
    logStream: { write: (line) => logLines.push(line) },
  });
  const login = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'analista@austral.test', password: PASSWORD },
  });
  const sid = login.cookies.find((c) => c.name === 'sid')?.value ?? '';
  return app.inject({
    method: 'GET',
    url: '/api/ledger/accounts/acc_1',
    headers: { cookie: `sid=${sid}`, traceparent: TRACEPARENT },
  });
}

const respondWith = (status: number, body: unknown): LedgerClient => ({
  get: () => Promise.resolve({ status, body }),
});

describe('ledger error handling', () => {
  it('passes successful responses through unchanged', async () => {
    const res = await getAccount(respondWith(200, { id: 'acc_1' }));

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: 'acc_1' });
  });

  it('hides 5xx detail from the browser, keeps it in the log and returns the correlation id', async () => {
    const res = await getAccount(
      respondWith(500, { message: 'SELECT * FROM postings failed at pg-internal:5432' }),
    );

    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({
      error: 'ledger_unavailable',
      message: 'The ledger could not complete the request.',
      correlationId: TRACE_ID,
    });
    expect(res.headers['x-correlation-id']).toBe(TRACE_ID);
    expect(res.payload).not.toContain('SELECT');
    const logged = logLines.join('');
    expect(logged).toContain('pg-internal:5432');
    expect(logged).toContain(TRACE_ID);
  });

  it.each([
    [400, 'invalid_request'],
    [404, 'not_found'],
    [409, 'conflict'],
    [422, 'unprocessable'],
    [429, 'rate_limited'],
  ])(
    'maps upstream %i to the allowlisted code %s without the upstream message',
    async (status, code) => {
      const res = await getAccount(
        respondWith(status, { message: 'account acc_1 missing in shard 3' }),
      );

      expect(res.statusCode).toBe(status);
      expect(res.json()).toMatchObject({ error: code, correlationId: TRACE_ID });
      expect(res.payload).not.toContain('shard');
    },
  );

  it.each([401, 403, 418])('reports upstream %i as a generic bad gateway', async (status) => {
    const res = await getAccount(respondWith(status, { message: 'key ops-xyz rejected' }));

    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({ error: 'ledger_unavailable' });
    expect(res.payload).not.toContain('ops-xyz');
  });

  it('returns the same generic error when the ledger is unreachable', async () => {
    const res = await getAccount({
      get: () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.9:3000')),
    });

    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({ error: 'ledger_unavailable', correlationId: TRACE_ID });
    expect(res.payload).not.toContain('ECONNREFUSED');
    expect(logLines.join('')).toContain('ECONNREFUSED');
  });
});
