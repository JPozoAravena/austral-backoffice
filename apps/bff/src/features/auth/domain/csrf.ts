import { createHmac, timingSafeEqual } from 'node:crypto';

export function csrfTokenFor(sessionId: string, secret: string): string {
  return createHmac('sha256', secret).update(sessionId).digest('hex');
}

export function isValidCsrfToken(candidate: string, sessionId: string, secret: string): boolean {
  const expected = Buffer.from(csrfTokenFor(sessionId, secret));
  const received = Buffer.from(candidate);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
