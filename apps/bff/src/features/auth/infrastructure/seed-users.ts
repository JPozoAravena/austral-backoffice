import type { PasswordHasher, UserRepository } from '../application/ports.js';
import type { Role, User } from '../domain/user.js';

const SEED: readonly { id: string; email: string; name: string; role: Role }[] = [
  { id: 'u-analyst', email: 'analista@austral.test', name: 'Camila Rojas', role: 'ANALYST' },
  { id: 'u-operator', email: 'operador@austral.test', name: 'Diego Munoz', role: 'OPERATOR' },
  {
    id: 'u-supervisor',
    email: 'supervisor@austral.test',
    name: 'Valentina Soto',
    role: 'SUPERVISOR',
  },
  { id: 'u-auditor', email: 'auditor@austral.test', name: 'Matias Fuentes', role: 'AUDITOR' },
];

export async function createSeedUserRepository(
  password: string,
  hasher: PasswordHasher,
): Promise<UserRepository> {
  const passwordHash = await hasher.hash(password);
  const byEmail = new Map<string, User>(SEED.map((u) => [u.email, { ...u, passwordHash }]));
  return { findByEmail: (email) => Promise.resolve(byEmail.get(email)) };
}
