import type { PublicUser, User } from '../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): Promise<User | undefined>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export type SessionData = PublicUser;

export interface SessionStore {
  create(data: SessionData): Promise<string>;
  get(sessionId: string): Promise<SessionData | undefined>;
  destroy(sessionId: string): Promise<void>;
}
