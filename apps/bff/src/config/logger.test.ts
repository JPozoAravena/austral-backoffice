import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { loggerOptions } from './logger.js';

async function captureLog(log: (info: (obj: object, msg: string) => void) => void) {
  const lines: string[] = [];
  const options = loggerOptions('development');
  if (!options) throw new Error('logger disabled');
  const app = Fastify({
    logger: { ...options, stream: { write: (line: string) => lines.push(line) } },
  });
  await app.ready();
  log((obj, msg) => app.log.info(obj, msg));
  await app.close();
  return lines.join('');
}

describe('logger redaction', () => {
  it('disables logging in test', () => {
    expect(loggerOptions('test')).toBe(false);
  });

  it('redacts secrets and personal data at the top level and nested', async () => {
    const output = await captureLog((info) =>
      info(
        {
          password: 'top-secret-1',
          email: 'top@austral.test',
          req: {
            headers: {
              authorization: 'Bearer ops-key-1',
              cookie: 'sid=cookie-1',
              'x-csrf-token': 'csrf-1',
            },
            body: { email: 'body@austral.test', password: 'body-secret-1', anything: 'body-any-1' },
            query: { token: 'query-token-1' },
          },
          res: { headers: { 'set-cookie': 'sid=set-cookie-1' } },
          user: { profile: { email: 'deep@austral.test', apiKey: 'api-key-1' } },
          ctx: { a: { b: { csrfToken: 'csrf-deep-1', passwordHash: '$argon2id$hash-1' } } },
        },
        'nested',
      ),
    );

    for (const secret of [
      'top-secret-1',
      'top@austral.test',
      'ops-key-1',
      'cookie-1',
      'csrf-1',
      'body@austral.test',
      'body-secret-1',
      'body-any-1',
      'query-token-1',
      'set-cookie-1',
      'deep@austral.test',
      'api-key-1',
      'csrf-deep-1',
      'hash-1',
    ]) {
      expect(output).not.toContain(secret);
    }
    expect(output).toContain('[redacted]');
    expect(output).toContain('nested');
  });
});
