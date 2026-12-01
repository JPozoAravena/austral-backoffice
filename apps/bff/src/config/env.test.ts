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

  it('trusts no proxy by default and parses IPs and CIDRs from TRUST_PROXY', () => {
    expect(loadEnv(valid).TRUST_PROXY).toBe(false);
    expect(loadEnv({ ...valid, TRUST_PROXY: '172.28.0.0/24, 10.0.0.5' }).TRUST_PROXY).toEqual([
      '172.28.0.0/24',
      '10.0.0.5',
    ]);
  });

  it('rejects TRUST_PROXY values that would trust everything', () => {
    expect(() => loadEnv({ ...valid, TRUST_PROXY: 'true' })).toThrow('TRUST_PROXY');
  });

  it('names the invalid keys without echoing their values', () => {
    expect(() => loadEnv({ ...valid, SESSION_SECRET: 'short' })).toThrow(
      'Invalid environment: SESSION_SECRET',
    );
  });
});
