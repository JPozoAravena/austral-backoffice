// pino wildcards match exactly one path segment, so nested levels are listed explicitly.
const SENSITIVE_KEYS = ['password', 'email', 'csrfToken', 'apiKey', 'passwordHash', 'token'];

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  'req.body.*',
  'req.query.*',
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`, `*.*.*.${key}`]),
];

interface LoggerOptions {
  level: string;
  redact: { paths: string[]; censor: string };
}

export function loggerOptions(nodeEnv: string): false | LoggerOptions {
  if (nodeEnv === 'test') return false;
  return { level: 'info', redact: { paths: REDACT_PATHS, censor: '[redacted]' } };
}
