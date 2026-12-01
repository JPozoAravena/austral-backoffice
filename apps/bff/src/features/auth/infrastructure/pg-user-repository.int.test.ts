import { randomBytes } from 'node:crypto';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type DatabaseHandle } from '../../../db/client.js';
import { runMigrations } from '../../../db/migrate.js';
import { argon2Hasher } from './argon2-hasher.js';
import { createPgUserRepository } from './pg-user-repository.js';
import { DEMO_USERS, seedDemoUsers } from './seed-users.js';
import { users } from './users-table.js';

const PASSWORD = randomBytes(18).toString('base64url');

let container: StartedPostgreSqlContainer;
let handle: DatabaseHandle;

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:18.7-alpine').start();
  handle = createDatabase(container.getConnectionUri());
  await runMigrations(handle.db);
});

afterAll(async () => {
  await handle.close();
  await container.stop();
});

describe('PgUserRepository and seed', () => {
  it('seeds the four demo users with an argon2id hash', async () => {
    expect(await seedDemoUsers(handle.db, PASSWORD, argon2Hasher)).toBe(DEMO_USERS.length);

    const repo = createPgUserRepository(handle.db);
    const supervisor = await repo.findByEmail('supervisor@austral.test');

    expect(supervisor).toMatchObject({ role: 'SUPERVISOR', name: 'Valentina Soto' });
    expect(supervisor?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await argon2Hasher.verify(supervisor?.passwordHash ?? '', PASSWORD)).toBe(true);
  });

  it('is idempotent: a second run creates nothing and keeps existing hashes', async () => {
    const repo = createPgUserRepository(handle.db);
    const before = await repo.findByEmail('analista@austral.test');

    expect(
      await seedDemoUsers(handle.db, randomBytes(18).toString('base64url'), argon2Hasher),
    ).toBe(0);

    const after = await repo.findByEmail('analista@austral.test');
    expect(after?.passwordHash).toBe(before?.passwordHash);
    expect(await handle.db.select().from(users)).toHaveLength(DEMO_USERS.length);
  });

  it('returns undefined for an unknown email', async () => {
    expect(await createPgUserRepository(handle.db).findByEmail('nadie@austral.test')).toBe(
      undefined,
    );
  });

  it('enforces unique emails at the database level', async () => {
    const [row] = await handle.db.select().from(users).limit(1);
    const duplicate = handle.db
      .insert(users)
      .values({
        email: row?.email ?? '',
        name: 'Dup',
        passwordHash: 'x',
        role: 'ANALYST',
      })
      .execute();

    await expect(duplicate).rejects.toThrow();
  });

  it('rejects roles outside the enum', async () => {
    const invalid = handle.db
      .insert(users)
      .values({ email: 'x@austral.test', name: 'X', passwordHash: 'x', role: 'ROOT' as 'ANALYST' })
      .execute();

    await expect(invalid).rejects.toThrow();
  });
});
