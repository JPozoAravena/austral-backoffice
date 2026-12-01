import { describe, expect, it } from 'vitest';
import { createLedgerClient } from './ledger-client.js';

describe('createLedgerClient', () => {
  it('sends the API key as a bearer token with traceparent and parses JSON', async () => {
    let captured: { url: string; headers: Headers } | undefined;
    const fetchFn: typeof fetch = (input, init) => {
      captured = { url: String(input), headers: new Headers(init?.headers) };
      return Promise.resolve(new Response(JSON.stringify({ id: 'acc_1' }), { status: 200 }));
    };
    const client = createLedgerClient({
      baseUrl: 'http://ledger:3000/',
      apiKey: 'ops-key',
      fetchFn,
    });

    const res = await client.get('/v1/accounts/acc_1', '00-aaaa-bbbb-01');

    expect(res).toEqual({ status: 200, body: { id: 'acc_1' } });
    expect(captured?.url).toBe('http://ledger:3000/v1/accounts/acc_1');
    expect(captured?.headers.get('authorization')).toBe('Bearer ops-key');
    expect(captured?.headers.get('traceparent')).toBe('00-aaaa-bbbb-01');
  });

  it('passes through upstream error statuses and empty bodies', async () => {
    const fetchFn: typeof fetch = () => Promise.resolve(new Response(null, { status: 404 }));
    const client = createLedgerClient({ baseUrl: 'http://ledger:3000', apiKey: 'k', fetchFn });

    expect(await client.get('/v1/accounts/x', 'tp')).toEqual({ status: 404, body: null });
  });
});
