import type { PublicUser, User } from '../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): Promise<User | undefined>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export interface LoginThrottle {
  /** Atomically counts one attempt; false means the limit is exceeded and the attempt must be refused. */
  attempt(key: string): Promise<boolean>;
  reset(key: string): Promise<void>;
}

export type SessionData = PublicUser;

export interface SessionStore {
  create(data: SessionData): Promise<string>;
  get(sessionId: string): Promise<SessionData | undefined>;
  destroy(sessionId: string): Promise<void>;
}
