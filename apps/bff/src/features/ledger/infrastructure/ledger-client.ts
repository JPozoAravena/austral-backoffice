export interface LedgerResponse {
  status: number;
  body: unknown;
}

export interface LedgerClient {
  get(path: string, traceparent: string): Promise<LedgerResponse>;
}

export interface LedgerClientOptions {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/** The ops API key lives only here, on the server, and is never forwarded to the browser. */
export function createLedgerClient(options: LedgerClientOptions): LedgerClient {
  const { baseUrl, apiKey, timeoutMs = 5000, fetchFn = fetch } = options;
  const base = baseUrl.replace(/\/+$/, '');

  return {
    async get(path, traceparent) {
      const res = await fetchFn(`${base}${path}`, {
        method: 'GET',
        headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json', traceparent },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      return { status: res.status, body: text ? (JSON.parse(text) as unknown) : null };
    },
  };
}
