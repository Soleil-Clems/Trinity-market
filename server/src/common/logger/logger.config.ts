import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../../config/env.js';

const REQUEST_ID_HEADER = 'x-request-id';
const REQUEST_ID_PATTERN = /^[\w-]{8,64}$/;
const LOG_LEVELS: Record<Env['NODE_ENV'], string> = {
  development: 'debug',
  test: 'silent',
  production: 'info',
};

const SENSITIVE_QUERY_PARAMS = ['code', 'state', 'session_state', 'token'];

export function redactUrl(url: string | undefined): string | undefined {
  if (!url?.includes('?')) {
    return url;
  }

  const [path, query] = url.split('?', 2);
  const params = new URLSearchParams(query);

  for (const name of SENSITIVE_QUERY_PARAMS) {
    if (params.has(name)) {
      params.set(name, '[REDACTED]');
    }
  }

  return `${path}?${params.toString().replaceAll('%5BREDACTED%5D', '[REDACTED]')}`;
}

export function resolveRequestId(
  request: IncomingMessage,
  response: ServerResponse,
): string {
  const incoming = request.headers[REQUEST_ID_HEADER];
  const requestId =
    typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)
      ? incoming
      : randomUUID();

  response.setHeader(REQUEST_ID_HEADER, requestId);

  return requestId;
}

const PRETTY_TRANSPORT = {
  target: 'pino-pretty',
  options: {
    colorize: true,
    translateTime: 'SYS:HH:MM:ss',
    ignore: 'pid,hostname,context,req,res,responseTime',
    messageFormat:
      '{if context}[{context}] {end}{if req.method}{req.method} {req.url} {end}{if res.statusCode}→ {res.statusCode} ({responseTime} ms) {end}{msg}',
  },
};

export function buildLoggerParams(nodeEnv: Env['NODE_ENV']): Params {
  return {
    pinoHttp: {
      level: LOG_LEVELS[nodeEnv],
      ...(nodeEnv === 'development' ? { transport: PRETTY_TRANSPORT } : {}),
      genReqId: resolveRequestId,
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
      ],
      serializers: {
        req: (request: { url?: string }) => ({
          ...request,
          url: redactUrl(request.url),
        }),
      },
      autoLogging: {
        ignore: (request) => request.url === '/api/health',
      },
    },
  };
}
