import { createHash } from 'node:crypto';

export interface ThrottleKeys {
  /** One client address trying one account. */
  pair: string;
  /** One account, from anywhere (password spraying across many IPs). */
  email: string;
}

const digest = (input: string): string => createHash('sha256').update(input).digest('hex');

/** Hashed so neither the email nor the IP is stored in clear text in Redis. */
export function throttleKeys(ip: string, email: string): ThrottleKeys {
  const normalized = email.trim().toLowerCase();
  return { pair: digest(`pair|${ip}|${normalized}`), email: digest(`email|${normalized}`) };
}
