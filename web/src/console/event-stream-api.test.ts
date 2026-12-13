import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  connectEventStream,
  parseStreamHeaders,
  prepareStreamRequest,
  sendStreamMessage,
  streamEndOutcome,
} from './event-stream-api';

const request = {
  protocol: 'sse' as const,
  url: 'http://localhost/events',
  headers: [],
  subprotocols: [],
  timeoutMs: 1000,
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('event stream transport', () => {
  it('decodes split UTF-8 and multiple frames without losing empty messages', async () => {
    const bytes = new TextEncoder().encode(
      '{"kind":"open","elapsedMs":0}\n{"kind":"message","elapsedMs":1,"data":"🌍"}\n{"kind":"message","elapsedMs":2}\n'
    );
    const body = new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    });
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } })
      );
    vi.stubGlobal('fetch', fetcher);
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('_protopeek_csrf_token=stream-token');
    const events = vi.fn();
    await connectEventStream(request, new AbortController().signal, events);
    expect(events.mock.calls.map(([event]) => event.data)).toEqual([undefined, '🌍', undefined]);
    expect(fetcher.mock.calls[0][1].headers['x-protopeek-csrf-token']).toBe('stream-token');
  });
  it('rejects invalid and oversized frames and cancels the stream', async () => {
    for (const text of [
      '{"kind":"oops","elapsedMs":0}\n',
      '{"kind":"message","elapsedMs":0,"data":{}}\n',
      'x'.repeat(513 * 1024),
    ]) {
      const cancel = vi.fn();
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(text));
        },
        cancel,
      });
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } })
          )
      );
      await expect(
        connectEventStream(request, new AbortController().signal, vi.fn())
      ).rejects.toThrow();
      expect(cancel).toHaveBeenCalled();
    }
  });
  it('reports a connection error and sends binary with its encoding', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('Invalid base64 message', { status: 400 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetcher);
    await expect(
      sendStreamMessage('session', '?', 'base64', new AbortController().signal)
    ).rejects.toThrow('Invalid base64');
    await sendStreamMessage('session', 'aGk=', 'base64', new AbortController().signal);
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
      sessionId: 'session',
      data: 'aGk=',
      encoding: 'base64',
    });
  });
  it('parses header values containing colons and rejects unnamed headers', () => {
    expect(parseStreamHeaders('Authorization: Bearer a:b\n\nX-Test: yes')).toEqual([
      { name: 'Authorization', value: 'Bearer a:b' },
      { name: 'X-Test', value: 'yes' },
    ]);
    expect(() => parseStreamHeaders(': bad')).toThrow('Name: value');
    expect(() => parseStreamHeaders('no spaces: a')).toThrow('Header 1');
    expect(() => parseStreamHeaders(`Cookie: ${'é'.repeat(4097)}`)).toThrow('8 KiB');
  });
  it('validates session inputs before dispatch, and never forwards WebSocket options to SSE', () => {
    expect(prepareStreamRequest('sse', request.url, '1', '', 'not a token')).toEqual(request);
    expect(() =>
      prepareStreamRequest('websocket', 'ws://example.test/', '1', '', 'not a token')
    ).toThrow('subprotocol');
    expect(() => prepareStreamRequest('sse', 'https://host/#fragment', '1', '', '')).toThrow(
      'fragment'
    );
    expect(() => prepareStreamRequest('sse', request.url, '121', '', '')).toThrow('duration');
  });
  it('distinguishes abnormal close with no evidence from the WebSocket receive limits', () => {
    expect(streamEndOutcome('websocket', { kind: 'closed', elapsedMs: 20, status: 1006 }, 0)).toBe(
      'failed'
    );
    expect(streamEndOutcome('websocket', { kind: 'limit', elapsedMs: 200 }, 500)).toBe('partial');
  });
});
