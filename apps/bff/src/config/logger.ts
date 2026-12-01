export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.email',
  '*.csrfToken',
  '*.apiKey',
];

interface LoggerOptions {
  level: string;
  redact: { paths: string[]; censor: string };
}

export function loggerOptions(nodeEnv: string): false | LoggerOptions {
  if (nodeEnv === 'test') return false;
  return { level: 'info', redact: { paths: REDACT_PATHS, censor: '[redacted]' } };
}
