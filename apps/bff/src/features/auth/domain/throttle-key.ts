import { createHash } from 'node:crypto';

/** Hashed so neither the email nor the IP is stored in clear text in Redis. */
export function throttleKey(ip: string, email: string): string {
  return createHash('sha256').update(`${ip}|${email.trim().toLowerCase()}`).digest('hex');
}
