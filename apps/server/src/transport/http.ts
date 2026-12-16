// HTTP: the second door to the same methods, pairing, tickets, and the pages.
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { ERROR_STATUS, MAX_MESSAGE_BYTES, pairRequestSchema, type Answer, type CallError } from '@hatstand/contract/protocol';
import type { Origins } from '../security/origins';
import type { Access } from '../security/access';
import type { Dispatch } from './dispatch';
import { DOCS_HEADERS, DOCS_SCRIPT, docsPage } from './docs-page';
import type { WebApp } from './web-app';

type HttpDeps = { origins(): Origins; access: Access; dispatch: Dispatch; webApp: WebApp };

const refuse = (reply: FastifyReply, error: CallError, status: number = ERROR_STATUS[error.code]) => reply.code(status).send({ ok: false, error } satisfies Answer);

const bearer = (request: FastifyRequest): string | null => request.headers.authorization?.match(/^Bearer (\S+)$/)?.[1] ?? null;

export function createHttp({ origins, access, dispatch, webApp }: HttpDeps): FastifyInstance {
  const http = Fastify({ bodyLimit: MAX_MESSAGE_BYTES, forceCloseConnections: true, logger: false, routerOptions: { maxParamLength: 200 } });
  http.removeContentTypeParser('text/plain');

  http.addHook('onRequest', async (request, reply) => {
    void reply.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer');
    if (!origins().allowsHost(request.headers.host)) return reply.code(421).type('text/plain').send('This is not an address of Hatstand.\n');
    const { origin } = request.headers;
    // The route that was found, because an address can be written in more than one way.
    const isApi = [request.url, request.routeOptions.url].some((url) => url?.startsWith('/api/'));
    if (origin === undefined || !isApi) return undefined;
    if (!origins().allowsOrigin(origin)) return refuse(reply, { code: 'REFUSED', message: 'This page cannot use Hatstand.' }, 403);
    void reply.header('Access-Control-Allow-Origin', origin).header('Vary', 'Origin');
    return undefined;
  });

  http.setErrorHandler((error: { statusCode?: number }, _request, reply) => {
    const status = error.statusCode ?? 500;
    if (status === 413) return refuse(reply, { code: 'INVALID_PARAMS', message: 'This message is too large.' }, 413);
    if (status < 500) return refuse(reply, { code: 'INVALID_PARAMS', message: 'Send the arguments as a JSON object, with Content-Type: application/json.' });
    return refuse(reply, { code: 'INTERNAL', message: 'Something went wrong in the server.' });
  });

  http.options('/api/*', async (_request, reply) =>
    reply.header('Access-Control-Allow-Methods', 'POST').header('Access-Control-Allow-Headers', 'authorization, content-type').code(204).send(),
  );

  http.post('/api/auth/pair', async (request, reply) => {
    if (request.headers.origin === undefined) return refuse(reply, { code: 'REFUSED', message: 'Pair a device from the page of Hatstand.' }, 403);
    const input = pairRequestSchema.safeParse(request.body);
    if (!input.success) return refuse(reply, { code: 'INVALID_PARAMS', message: input.error.issues[0]?.message ?? 'Write the code and a name.' });
    const paired = access.pair(input.data.code, input.data.name);
    if (paired === 'blocked') return refuse(reply, { code: 'REFUSED', message: 'Too many wrong codes. Wait a minute and try again.' }, 429);
    if (paired === 'wrong') return refuse(reply, { code: 'UNAUTHORIZED', message: 'This code is not right, or it is too old. Ask for a new one with "pnpm server:pair".' });
    return paired;
  });

  http.post('/api/auth/ticket', async (request, reply) => {
    const deviceId = access.deviceOf(bearer(request));
    if (!deviceId) return refuse(reply, { code: 'UNAUTHORIZED', message: 'This device is not paired.' });
    return { ticket: access.ticketFor(deviceId) };
  });

  http.post<{ Params: { method: string } }>('/api/v1/:method', async (request, reply) => {
    const deviceId = access.deviceOf(bearer(request));
    if (!deviceId) return refuse(reply, { code: 'UNAUTHORIZED', message: 'This device is not paired.' });
    const answer = await dispatch(request.params.method, request.body, { deviceId, local: origins().isLocal(request.headers.origin) });
    return reply.code(answer.ok ? 200 : ERROR_STATUS[answer.error.code]).send(answer);
  });

  http.get('/docs', async (_request, reply) => reply.headers(DOCS_HEADERS).type('text/html; charset=utf-8').send(docsPage()));

  http.get('/docs.js', async (_request, reply) => reply.type('text/javascript; charset=utf-8').send(DOCS_SCRIPT));

  http.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0] ?? '/';
    if (path === '/api' || path.startsWith('/api/')) return refuse(reply, { code: 'UNKNOWN_METHOD', message: 'There is nothing at this address.' });
    if (request.method !== 'GET') return reply.code(405).send();
    const file = webApp.find(path);
    if (!file) return reply.code(404).type('text/plain').send('There is nothing at this address.\n');
    return reply.headers(file.headers).send(file.content);
  });

  return http;
}
