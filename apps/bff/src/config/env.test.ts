import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  SESSION_SECRET: 's'.repeat(32),
  CSRF_SECRET: 'c'.repeat(32),
  LEDGER_BASE_URL: 'http://localhost:3000',
  LEDGER_API_KEY: 'key',
  SEED_USER_PASSWORD: 'long-enough-password',
};

describe('loadEnv', () => {
  it('applies defaults and parses a valid environment', () => {
    expect(loadEnv(valid)).toMatchObject({ BFF_PORT: 4000, NODE_ENV: 'development' });
  });

  it('names the invalid keys without echoing their values', () => {
    expect(() => loadEnv({ ...valid, SESSION_SECRET: 'short' })).toThrow(
      'Invalid environment: SESSION_SECRET',
    );
  });
});
