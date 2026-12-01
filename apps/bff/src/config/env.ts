import { z } from 'zod';

// Comma-separated IPs/CIDRs of the reverse proxy. Empty or unset trusts no proxy; "true" is rejected on purpose.
const IP_OR_CIDR = /^[0-9a-fA-F:.]+(\/\d{1,3})?$/;

const trustProxy = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  )
  .refine((entries) => entries.every((entry) => IP_OR_CIDR.test(entry)), {
    message: 'expected IPs or CIDRs',
  })
  .transform((entries) => (entries.length > 0 ? entries : false));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BFF_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  SESSION_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),
  TRUST_PROXY: trustProxy,
  LEDGER_BASE_URL: z.url(),
  LEDGER_API_KEY: z.string().min(1),
  SEED_USER_PASSWORD: z.string().min(12),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const keys = [...new Set(parsed.error.issues.map((i) => i.path.join('.')))];
    throw new Error(`Invalid environment: ${keys.join(', ')}`);
  }
  return parsed.data;
}
