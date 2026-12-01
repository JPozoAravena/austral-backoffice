import { eq } from 'drizzle-orm';
import type { Database } from '../../../db/client.js';
import type { UserRepository } from '../application/ports.js';
import { users } from './users-table.js';

export function createPgUserRepository(db: Database): UserRepository {
  return {
    async findByEmail(email) {
      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!row) return undefined;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        passwordHash: row.passwordHash,
      };
    },
  };
}
