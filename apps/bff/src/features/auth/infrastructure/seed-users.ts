import type { Database } from '../../../db/client.js';
import type { PasswordHasher } from '../application/ports.js';
import type { Role } from '../domain/user.js';
import { users } from './users-table.js';

export const DEMO_USERS: readonly { email: string; name: string; role: Role }[] = [
  { email: 'analista@austral.test', name: 'Camila Rojas', role: 'ANALYST' },
  { email: 'operador@austral.test', name: 'Diego Munoz', role: 'OPERATOR' },
  { email: 'supervisor@austral.test', name: 'Valentina Soto', role: 'SUPERVISOR' },
  { email: 'auditor@austral.test', name: 'Matias Fuentes', role: 'AUDITOR' },
];

/** Idempotent: existing emails are left untouched. Returns how many users were created. */
export async function seedDemoUsers(
  db: Database,
  password: string,
  hasher: PasswordHasher,
): Promise<number> {
  const passwordHash = await hasher.hash(password);
  const inserted = await db
    .insert(users)
    .values(DEMO_USERS.map((user) => ({ ...user, passwordHash })))
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  return inserted.length;
}
