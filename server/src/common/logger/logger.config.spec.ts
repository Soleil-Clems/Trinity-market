import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  redactUrl,
  buildLoggerParams,
  resolveRequestId,
} from './logger.config.js';

function createExchange(headers: Record<string, string> = {}) {
  const setHeader = vi.fn();

  return {
    request: { headers } as unknown as IncomingMessage,
    response: { setHeader } as unknown as ServerResponse,
    setHeader,
  };
}

describe('resolveRequestId', () => {
  it('generates an identifier and exposes it in the response', () => {
    const { request, response, setHeader } = createExchange();

    const requestId = resolveRequestId(request, response);

    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(setHeader).toHaveBeenCalledWith('x-request-id', requestId);
  });

  it('reuses a well-formed identifier sent by the caller', () => {
    const { request, response } = createExchange({
      'x-request-id': 'trace-12345678',
    });

    expect(resolveRequestId(request, response)).toBe('trace-12345678');
  });

  it('ignores a malformed identifier sent by the caller', () => {
    const { request, response } = createExchange({
      'x-request-id': 'bad id\nwith newline',
    });

    expect(resolveRequestId(request, response)).not.toBe(
      'bad id\nwith newline',
    );
  });
});

describe('buildLoggerParams', () => {
  it.each([
    ['development', 'debug'],
    ['test', 'silent'],
    ['production', 'info'],
  ] as const)('uses the %s log level', (nodeEnv, level) => {
    expect(buildLoggerParams(nodeEnv).pinoHttp).toMatchObject({ level });
  });

  it('prints readable logs in development only', () => {
    expect(buildLoggerParams('development').pinoHttp).toMatchObject({
      transport: { target: 'pino-pretty' },
    });
    expect(buildLoggerParams('production').pinoHttp).not.toHaveProperty(
      'transport',
    );
    expect(buildLoggerParams('test').pinoHttp).not.toHaveProperty('transport');
  });

  describe('redactUrl', () => {
    it('masks the authorization code and state of the Microsoft callback', () => {
      expect(
        redactUrl(
          '/api/auth/microsoft/callback?code=secret-code&state=abc&session_state=xyz',
        ),
      ).toBe(
        '/api/auth/microsoft/callback?code=[REDACTED]&state=[REDACTED]&session_state=[REDACTED]',
      );
    });

    it('keeps the other query parameters', () => {
      expect(redactUrl('/api/users?page=2&search=karim')).toBe(
        '/api/users?page=2&search=karim',
      );
    });

    it('leaves a URL without query string untouched', () => {
      expect(redactUrl('/api/health')).toBe('/api/health');
      expect(redactUrl(undefined)).toBeUndefined();
    });
  });
});
