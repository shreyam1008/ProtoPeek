import type { ReceiptOutcome } from './app/operation-receipts';

export type EventProtocol = 'websocket' | 'sse';
export type EventStreamRequest = {
  protocol: EventProtocol;
  url: string;
  headers: { name: string; value: string }[];
  subprotocols: string[];
  timeoutMs: number;
};
export type StreamEvent = {
  kind: 'open' | 'message' | 'closed' | 'limit';
  elapsedMs: number;
  sessionId?: string;
  data?: string;
  encoding?: 'text' | 'base64';
  event?: string;
  id?: string;
  detail?: string;
  status?: number;
  subprotocol?: string;
};

export function prepareStreamRequest(
  protocol: EventProtocol,
  url: string,
  duration: string,
  headers: string,
  subprotocols: string
): EventStreamRequest {
  const schemes = protocol === 'websocket' ? ['ws:', 'wss:'] : ['http:', 'https:'];
  const error = `Use ${schemes.join(' or ')} without embedded credentials or a fragment.`;
  let target: URL;
  try {
    target = new URL(url.trim());
  } catch {
    throw new Error(error);
  }
  if (
    !/^[a-z]+:\/\//i.test(url.trim()) ||
    !schemes.includes(target.protocol) ||
    target.username ||
    target.password ||
    target.hash
  )
    throw new Error(error);
  if (target.href.length > 8192) throw new Error('The encoded URL exceeds 8 KiB.');
  const seconds = Number(duration);
  if (!Number.isFinite(seconds) || seconds < 0.1 || seconds > 120)
    throw new Error('Session duration must be 0.1–120 seconds.');
  const protocols =
    protocol === 'websocket'
      ? subprotocols
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean)
      : [];
  if (protocols.length > 8 || protocols.some((name) => name.length > 128 || !token.test(name)))
    throw new Error(
      'Use up to 8 comma-separated WebSocket subprotocols of at most 128 characters each.'
    );
  return {
    protocol,
    url: target.href,
    headers: parseStreamHeaders(headers),
    subprotocols: protocols,
    timeoutMs: Math.round(seconds * 1000),
  };
}

// The SSE relay reports limits/read errors in its closed record; WebSocket uses
// a separate limit record and close codes. Never treat bare EOF as a clean close.
export function streamEndOutcome(
  protocol: EventProtocol,
  event: StreamEvent,
  received: number
): ReceiptOutcome {
  if (
    event.kind === 'limit' ||
    event.detail === 'Session duration reached' ||
    (protocol === 'sse' && event.detail?.startsWith('stopped '))
  )
    return 'partial';
  if (event.detail === 'Request cancelled') return 'cancelled';
  if (
    protocol === 'sse'
      ? event.detail === 'Server ended the event stream'
      : event.status === 1000 || event.status === 1001
  )
    return 'success';
  return received ? 'partial' : 'failed';
}

export function messageBytes(data: string, encoding: 'text' | 'base64') {
  if (encoding === 'text') return new TextEncoder().encode(data).length;
  // Match the relay's padded standard base64, including CR/LF line breaks.
  const compact = data.replace(/[\r\n]/g, '');
  if (compact.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact))
    throw new Error('Use standard base64 with padding for a binary message.');
  return atob(compact).length;
}

async function post(path: string, value: unknown, signal: AbortSignal) {
  const response = await fetch(new URL(path, window.location.href), {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'x-protopeek-csrf-token':
        document.cookie.match(/(?:^|;\s*)_protopeek_csrf_token=([^;]+)/)?.[1] ?? '',
    },
    body: JSON.stringify(value),
    signal,
  });
  if (!response.ok) {
    const reader = response.body?.getReader();
    let message = '';
    try {
      if (reader) {
        const chunk = await reader.read();
        message = new TextDecoder().decode(chunk.value?.subarray(0, 8192)).trim();
      }
    } finally {
      await reader?.cancel().catch(() => undefined);
      reader?.releaseLock();
    }
    throw new Error(message || `Request failed (${response.status})`);
  }
  return response;
}

export async function connectEventStream(
  request: EventStreamRequest,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void
) {
  const response = await post('api/events/connect', request, signal);
  if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
    await response.body?.cancel();
    throw new Error(
      'The server did not return an event stream. Update the local ProtoPeek server.'
    );
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let bytes = 0;
  let count = 0;
  const consume = (line: string) => {
    if (!line.trim()) return;
    if (++count > 502 || line.length > 512 * 1024) throw new Error('Event stream limit exceeded.');
    const event: unknown = JSON.parse(line);
    if (
      !event ||
      typeof event !== 'object' ||
      !('kind' in event) ||
      !['open', 'message', 'closed', 'limit'].includes(String(event.kind)) ||
      !('elapsedMs' in event) ||
      typeof event.elapsedMs !== 'number'
    )
      throw new Error('The server returned an invalid stream event.');
    const fields = event as Record<string, unknown>;
    if (
      !Number.isFinite(fields.elapsedMs) ||
      ['sessionId', 'data', 'event', 'id', 'detail', 'subprotocol'].some(
        (key) => fields[key] !== undefined && typeof fields[key] !== 'string'
      ) ||
      (fields.status !== undefined && !Number.isInteger(fields.status)) ||
      (fields.encoding !== undefined && fields.encoding !== 'text' && fields.encoding !== 'base64')
    )
      throw new Error('The server returned invalid event data.');
    onEvent(event as StreamEvent);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      // JSON escaping can expand a bounded 2 MiB wire payload sixfold.
      if (bytes > 14 * 1024 * 1024) throw new Error('Event stream byte limit exceeded.');
      pending += decoder.decode(value, { stream: true });
      let newline = pending.indexOf('\n');
      while (newline >= 0) {
        consume(pending.slice(0, newline));
        pending = pending.slice(newline + 1);
        newline = pending.indexOf('\n');
      }
      if (pending.length > 512 * 1024) throw new Error('Event exceeds the display limit.');
    }
    pending += decoder.decode();
    if (pending.trim()) consume(pending);
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function sendStreamMessage(
  sessionId: string,
  data: string,
  encoding: 'text' | 'base64',
  signal: AbortSignal
) {
  await post('api/events/send', { sessionId, data, encoding }, signal);
}

const token = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
export function parseStreamHeaders(text: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length > 32) throw new Error('Use up to 32 headers.');
  return lines.map((line, index) => {
    const separator = line.indexOf(':');
    if (separator <= 0) throw new Error('Enter each header as Name: value on its own line.');
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (!token.test(name) || name.length > 256 || new TextEncoder().encode(value).length > 8192)
      throw new Error(
        `Header ${index + 1} needs a valid name (up to 256 characters) and a value up to 8 KiB.`
      );
    return { name, value };
  });
}
