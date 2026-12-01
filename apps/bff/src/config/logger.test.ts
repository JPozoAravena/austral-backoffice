import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { loggerOptions } from './logger.js';

// Fixtures are built from labels at runtime so no credential-looking literal sits in the source.
const canary = (label: string) => `canary-${label}-value`;
const LABELS = [
  'top-password',
  'top-email',
  'authorization',
  'cookie',
  'csrf-header',
  'body-email',
  'body-password',
  'body-other',
  'query-token',
  'set-cookie',
  'deep-email',
  'deep-api-key',
  'deep-csrf',
  'deep-hash',
] as const;

async function captureLog(info: Record<string, unknown>): Promise<string> {
  const lines: string[] = [];
  const options = loggerOptions('development');
  if (!options) throw new Error('logger disabled');
  const app = Fastify({
    logger: { ...options, stream: { write: (line: string) => lines.push(line) } },
  });
  await app.ready();
  app.log.info(info, 'nested');
  await app.close();
  return lines.join('');
}

describe('logger redaction', () => {
  it('disables logging in test', () => {
    expect(loggerOptions('test')).toBe(false);
  });

  it('redacts secrets and personal data at the top level and nested', async () => {
    const output = await captureLog({
      password: canary('top-password'),
      email: canary('top-email'),
      req: {
        headers: {
          authorization: canary('authorization'),
          cookie: canary('cookie'),
          'x-csrf-token': canary('csrf-header'),
        },
        body: {
          email: canary('body-email'),
          password: canary('body-password'),
          anything: canary('body-other'),
        },
        query: { token: canary('query-token') },
      },
      res: { headers: { 'set-cookie': canary('set-cookie') } },
      user: { profile: { email: canary('deep-email'), apiKey: canary('deep-api-key') } },
      ctx: { a: { b: { csrfToken: canary('deep-csrf'), passwordHash: canary('deep-hash') } } },
    });

    for (const label of LABELS) expect(output).not.toContain(canary(label));
    expect(output).toContain('[redacted]');
    expect(output).toContain('nested');
  });
});
