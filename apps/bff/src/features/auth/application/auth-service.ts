import { toPublicUser, type PublicUser } from '../domain/user.js';
import type { PasswordHasher, UserRepository } from './ports.js';

export interface AuthService {
  authenticate(email: string, password: string): Promise<PublicUser | undefined>;
}

export async function createAuthService(
  users: UserRepository,
  hasher: PasswordHasher,
): Promise<AuthService> {
  // Verified when the email is unknown so both failure paths cost the same.
  const decoyHash = await hasher.hash('decoy-password-not-in-use');

  return {
    async authenticate(email, password) {
      const user = await users.findByEmail(email.trim().toLowerCase());
      const valid = await hasher.verify(user?.passwordHash ?? decoyHash, password);
      return user && valid ? toPublicUser(user) : undefined;
    },
  };
}
