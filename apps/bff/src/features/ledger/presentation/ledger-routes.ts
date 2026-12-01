import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Guards } from '../../auth/presentation/guards.js';
import { clientErrorFor, LEDGER_UNAVAILABLE } from '../application/error-mapping.js';
import type { LedgerClient } from '../infrastructure/ledger-client.js';

const idParams = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });
const postingsQuery = z.object({
  cursor: z.string().max(256).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
const trialBalanceQuery = z.object({ asOf: z.iso.datetime().optional() });

const TRACEPARENT = /^[\da-f]{2}-[\da-f]{32}-[\da-f]{16}-[\da-f]{2}$/;

function traceparentFor(request: FastifyRequest): string {
  const incoming = request.headers['traceparent'];
  if (typeof incoming === 'string' && TRACEPARENT.test(incoming)) return incoming;
  return `00-${randomBytes(16).toString('hex')}-${randomBytes(8).toString('hex')}-01`;
}

function withQuery(path: string, query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function registerLedgerRoutes(
  app: FastifyInstance,
  ledger: LedgerClient,
  guards: Guards,
): void {
  const anyRole = guards.authorize('ANALYST', 'OPERATOR', 'SUPERVISOR', 'AUDITOR');
  const oversight = guards.authorize('SUPERVISOR', 'AUDITOR');

  async function forward(request: FastifyRequest, reply: FastifyReply, path: string) {
    const traceparent = traceparentFor(request);
    // The trace id doubles as the correlation id the user can quote to support.
    const correlationId = traceparent.split('-')[1] ?? '';
    void reply.header('traceparent', traceparent).header('x-correlation-id', correlationId);
    try {
      const upstream = await ledger.get(path, traceparent);
      if (upstream.status < 400) return reply.code(upstream.status).send(upstream.body);

      // The upstream detail stays in the log; the browser gets a fixed, allowlisted error.
      request.log.error(
        { correlationId, upstreamStatus: upstream.status, upstreamBody: upstream.body },
        'ledger returned an error',
      );
      const { status, ...error } = clientErrorFor(upstream.status);
      return reply.code(status).send({ ...error, correlationId });
    } catch (err) {
      request.log.error({ err, correlationId }, 'ledger request failed');
      const { status, ...error } = LEDGER_UNAVAILABLE;
      return reply.code(status).send({ ...error, correlationId });
    }
  }

  app.get('/api/ledger/accounts/:id', { preHandler: anyRole }, (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_request' });
    return forward(request, reply, `/v1/accounts/${params.data.id}`);
  });

  app.get('/api/ledger/accounts/:id/postings', { preHandler: anyRole }, (request, reply) => {
    const params = idParams.safeParse(request.params);
    const query = postingsQuery.safeParse(request.query);
    if (!params.success || !query.success)
      return reply.code(400).send({ error: 'invalid_request' });
    return forward(
      request,
      reply,
      withQuery(`/v1/accounts/${params.data.id}/postings`, query.data),
    );
  });

  app.get('/api/ledger/reports/trial-balance', { preHandler: oversight }, (request, reply) => {
    const query = trialBalanceQuery.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: 'invalid_request' });
    return forward(request, reply, withQuery('/v1/reports/trial-balance', query.data));
  });

  app.get('/api/ledger/reports/reconciliation', { preHandler: oversight }, (request, reply) =>
    forward(request, reply, '/v1/reports/reconciliation'),
  );
}
