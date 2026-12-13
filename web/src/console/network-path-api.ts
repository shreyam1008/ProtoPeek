import { readBoundedText } from '@/shared/bounded-response';
import {
  normalizePathCapabilities,
  normalizePathTrace,
  type PathCapabilities,
  type PathTrace,
} from './network-path';

export type PathTraceRequest = {
  destination: string;
  family: 'auto' | 'ipv4' | 'ipv6';
  method: 'auto' | 'udp' | 'icmp' | 'tcp';
  destinationPort: number;
  maxHops: number;
  probesPerHop: number;
  perProbeTimeoutMs: number;
  wallTimeoutMs: number;
  consent: {
    activeProbe: true;
    publicTarget: boolean;
  };
};

function endpoint(path: string) {
  return new URL(path, window.location.href).toString();
}

function csrfToken() {
  return document.cookie.match(/(?:^|;\s*)_protopeek_csrf_token=([^;]+)/)?.[1] ?? '';
}

async function boundedError(response: Response) {
  const { text, truncated } = await readBoundedText(response, 8 * 1024);
  const fallback = `${response.status} ${response.statusText}`.trim() || 'Request failed.';
  return `${text.trim() || fallback}${truncated ? '…' : ''}`;
}

export async function fetchPathCapabilities(signal?: AbortSignal): Promise<PathCapabilities> {
  const response = await fetch(endpoint('api/path/capabilities'), {
    method: 'GET',
    credentials: 'same-origin',
    signal,
  });
  if (!response.ok) throw new Error(await boundedError(response));
  return normalizePathCapabilities(await readPathJSON(response, 64 * 1024));
}

export async function traceNetworkPath(
  request: PathTraceRequest,
  signal?: AbortSignal
): Promise<PathTrace> {
  const response = await fetch(endpoint('api/path/trace'), {
    method: 'POST',
    credentials: 'same-origin',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-protopeek-csrf-token': csrfToken(),
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(await boundedError(response));
  return normalizePathTrace(await readPathJSON(response, 1024 * 1024));
}

async function readPathJSON(response: Response, limit: number): Promise<unknown> {
  const body = await readBoundedText(response, limit);
  if (body.truncated) throw new Error('Path evidence exceeded its response limit.');
  try {
    return JSON.parse(body.text) as unknown;
  } catch {
    throw new Error(
      'The local ProtoPeek API did not return readable path evidence. Check that the local server is running.'
    );
  }
}
