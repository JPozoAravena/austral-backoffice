import type { SessionData, SessionStore } from '../application/ports.js';
import { newSessionId } from './redis-session-store.js';

export function createMemorySessionStore(): SessionStore {
  const sessions = new Map<string, SessionData>();
  return {
    create(data) {
      const sessionId = newSessionId();
      sessions.set(sessionId, data);
      return Promise.resolve(sessionId);
    },
    get: (sessionId) => Promise.resolve(sessions.get(sessionId)),
    destroy(sessionId) {
      sessions.delete(sessionId);
      return Promise.resolve();
    },
  };
}
