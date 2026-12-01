import type { ThrottleKeys } from '../domain/throttle-key.js';
import type { PublicUser, User } from '../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): Promise<User | undefined>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export interface LoginThrottle {
  /** Atomically counts one attempt; false means a limit is exceeded and the attempt must be refused. */
  attempt(keys: ThrottleKeys): Promise<boolean>;
  /** A successful login clears the pair counter and refunds its attempt on the email counter. */
  succeed(keys: ThrottleKeys): Promise<void>;
}

export type SessionData = PublicUser;

export interface SessionStore {
  create(data: SessionData): Promise<string>;
  get(sessionId: string): Promise<SessionData | undefined>;
  destroy(sessionId: string): Promise<void>;
}
