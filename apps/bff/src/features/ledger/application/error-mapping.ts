export interface ClientError {
  status: number;
  error: string;
  message: string;
}

// The only upstream 4xx statuses the browser may learn about, with fixed wording.
// Anything else (including 401/403, which mean our own API key was refused) is
// the BFF's problem, not the user's, and is reported as a generic bad gateway.
const ALLOWED_4XX: Readonly<Record<number, ClientError>> = {
  400: { status: 400, error: 'invalid_request', message: 'The request was not valid.' },
  404: { status: 404, error: 'not_found', message: 'The resource was not found.' },
  409: { status: 409, error: 'conflict', message: 'The request conflicts with the current state.' },
  422: { status: 422, error: 'unprocessable', message: 'The request could not be processed.' },
  429: { status: 429, error: 'rate_limited', message: 'Too many requests, try again later.' },
};

export const LEDGER_UNAVAILABLE: ClientError = {
  status: 502,
  error: 'ledger_unavailable',
  message: 'The ledger could not complete the request.',
};

export function clientErrorFor(upstreamStatus: number): ClientError {
  return ALLOWED_4XX[upstreamStatus] ?? LEDGER_UNAVAILABLE;
}
