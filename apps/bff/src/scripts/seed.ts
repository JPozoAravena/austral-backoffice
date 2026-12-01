import { z } from 'zod';
import { createDatabase } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { argon2Hasher } from '../features/auth/infrastructure/argon2-hasher.js';
import { seedDemoUsers } from '../features/auth/infrastructure/seed-users.js';

if (process.env['NODE_ENV'] === 'production') {
  process.stderr.write('Refusing to seed demo users with NODE_ENV=production.\n');
  process.exit(1);
}

const env = z
  .object({ DATABASE_URL: z.url(), SEED_USER_PASSWORD: z.string().min(12) })
  .parse(process.env);

const { db, close } = createDatabase(env.DATABASE_URL);
try {
  await runMigrations(db);
  const created = await seedDemoUsers(db, env.SEED_USER_PASSWORD, argon2Hasher);
  process.stdout.write(`Seed complete: ${String(created)} user(s) created.\n`);
} finally {
  await close();
}
