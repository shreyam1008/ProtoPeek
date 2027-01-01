import type { PendingHandoffInput } from './app/handoff-types';

export type ServiceWorkbench =
  | 'http'
  | 'grpc-tls'
  | 'grpc-plaintext'
  | 'websocket'
  | 'sse'
  | 'capnp-tcp'
  | 'capnp-tls'
  | 'path'
  | 'route';
type ServiceEntry = { ok: true; handoff: PendingHandoffInput } | { ok: false; error: string };

/** Prepare a manual draft. This parser never probes or guesses a remote HTTP transport. */
export function prepareServiceEntry(value: string, workbench: ServiceWorkbench): ServiceEntry {
  const input = value.trim();
  const socket = workbench === 'websocket';
  const stream = socket || workbench === 'sse';
  const maximum = workbench === 'http' || stream ? 2048 : 512;
  if (!input) return { ok: false, error: 'Enter the address you want to open.' };
  if (new TextEncoder().encode(input).length > maximum)
    return { ok: false, error: `Use an address of at most ${maximum} bytes.` };
  if (
    /[\s\\]/.test(input) ||
    [...input].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
  )
    return {
      ok: false,
      error: 'Remove spaces, control characters and backslashes from the address.',
    };
  try {
    const absolute = /^[a-z][a-z\d+.-]*:\/\//i.test(input);
    const isHost = workbench === 'path' || workbench === 'route';
    const host =
      isHost && !absolute && !input.includes('[') && input.split(':').length > 2
        ? `[${input}]`
        : input;
    const parsed = new URL(absolute ? input : `${socket ? 'ws' : 'http'}://${host}`);
    if (parsed.username || parsed.password)
      return {
        ok: false,
        error: 'Remove credentials from the address. Add auth in the workbench.',
      };
    if (
      !(socket ? /^wss?:$/ : /^https?:$/).test(parsed.protocol) ||
      /^[a-z]+:\/\/\//i.test(input) ||
      !parsed.hostname ||
      input.endsWith(':') ||
      parsed.port === '0' ||
      input.startsWith('/')
    )
      throw new Error();
    const provenance = {
      source: 'home-entry',
      quality: 'manual' as const,
      observedAt: new Date().toISOString(),
      path: '/',
    };
    if (isHost) {
      if (!absolute && /[/?#]/.test(input))
        return { ok: false, error: 'Enter a hostname, IP address or complete HTTP(S) URL.' };
      return {
        ok: true,
        handoff: {
          provenance,
          draft: {
            kind: workbench === 'path' ? 'path-target-draft' : 'next-hop-target-draft',
            target: { kind: 'next-hop-target', target: parsed.hostname.replace(/^\[|]$/g, '') },
          },
        },
      };
    }
    if (workbench === 'http' || stream) {
      if (parsed.href.length > maximum)
        return { ok: false, error: 'Use a complete URL of at most 2048 characters.' };
      if (stream && input.includes('#'))
        return { ok: false, error: 'Remove the fragment from the stream URL.' };
      if (!absolute && !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname.toLowerCase()))
        return {
          ok: false,
          error: socket
            ? 'Use an explicit ws:// or wss:// URL for a remote service.'
            : 'Use an explicit http:// or https:// URL for a remote service.',
        };
      return {
        ok: true,
        handoff: {
          provenance,
          draft: stream
            ? { kind: 'stream-url-draft', target: { kind: 'stream-url', url: parsed.href } }
            : { kind: 'http-url-draft', target: { kind: 'http-url', url: parsed.href } },
        },
      };
    }
    // URL canonicalization strips default ports even from bare RPC addresses.
    const authority = absolute ? input.split('://')[1].split('/')[0] : input;
    const explicitPort = authority.match(/:(\d{1,5})$/)?.[1];
    const port = parsed.port || explicitPort || (parsed.protocol === 'https:' ? '443' : '80');
    const address = `${parsed.hostname}:${Number(port)}`;
    if (workbench.startsWith('capnp')) {
      if (absolute || !explicitPort || /[/?#]/.test(input))
        return { ok: false, error: 'Use host:port for Cap’n Proto, for example localhost:7000.' };
      return {
        ok: true,
        handoff: {
          provenance,
          draft: {
            kind: 'capnp-target-draft',
            target: { kind: 'capnp-target', address, tls: workbench === 'capnp-tls' },
          },
        },
      };
    }
    if (parsed.pathname !== '/' || parsed.search || parsed.hash)
      return {
        ok: false,
        error: 'Use a host and port for gRPC. Remove the path, query and fragment.',
      };
    const plaintext = workbench === 'grpc-plaintext';
    if (absolute && (parsed.protocol === 'http:') !== plaintext)
      return {
        ok: false,
        error: `Choose gRPC · ${parsed.protocol === 'http:' ? 'plaintext' : 'TLS'} to match the address.`,
      };
    if (!absolute && !explicitPort)
      return { ok: false, error: 'Include a numeric port for gRPC, for example localhost:50051.' };
    return {
      ok: true,
      handoff: {
        provenance,
        draft: {
          kind: 'grpc-target-draft',
          target: { kind: 'grpc-target', address, plaintext },
        },
      },
    };
  } catch {
    return {
      ok: false,
      error: socket
        ? 'Use ws:// or wss:// for WebSocket.'
        : 'Enter a valid HTTP(S) URL or host:port. Put IPv6 addresses in brackets.',
    };
  }
}
