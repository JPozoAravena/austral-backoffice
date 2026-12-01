import { hash, verify } from '@node-rs/argon2';
import type { PasswordHasher } from '../application/ports.js';

export const argon2Hasher: PasswordHasher = {
  hash: (password) => hash(password),
  async verify(passwordHash, password) {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  },
};
