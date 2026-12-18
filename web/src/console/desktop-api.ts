import { type Measurement, project } from '../../../standalone/capture/project.js';
import { csrfToken, fetchJSON } from './api';

export type App = { pid: number; parent: number; instance: string; name: string };
export type Flow = {
  id: number;
  owner: App;
  shared?: boolean;
  protocol: string;
  local: string;
  peer?: string;
  state: string;
  role: string;
  first: number;
  last: number;
  sent?: string;
  received?: string;
  up?: string;
  down?: string;
};
export type Report = {
  observedAt: string;
  platform: string;
  processes: number;
  samples: number;
  flows: Flow[];
  partial: boolean;
  truncated: boolean;
};
export type Selection = { app: App; children: boolean; seconds: number };
export type SiteReport = {
  entries: Measurement[];
  skipped?: number;
  origins: {
    origin: string;
    count: number;
    errors: number;
    sent: number;
    received: number;
    sentKnown: number;
    receivedKnown: number;
  }[];
};

async function post<T>(path: string, body: unknown, signal: AbortSignal) {
  try {
    return await fetchJSON<T>(`api/desktop/${path}`, {
      method: 'POST',
      signal,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{"schemaVersion":')) {
      throw new Error(JSON.parse(error.message).error);
    }
    throw error;
  }
}

export function listApps(signal: AbortSignal) {
  return post<{ apps?: App[]; truncated: boolean }>(
    'apps',
    { acknowledgeLocalInspection: true },
    signal
  );
}

export async function watchApp(
  { app, seconds, children }: Selection,
  signal: AbortSignal,
  onSample: (report: Report) => void
) {
  const response = await fetch('api/desktop/apps', {
    method: 'POST',
    signal,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'x-protopeek-csrf-token': csrfToken(),
      Accept: 'application/x-ndjson',
    },
    body: JSON.stringify({
      acknowledgeLocalInspection: true,
      pid: app.pid,
      instance: app.instance,
      seconds,
      children,
    }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || 'Could not inspect this app. Refresh the list and try again.');
  }
  if (!response.body || !response.headers.get('content-type')?.startsWith('application/x-ndjson'))
    throw new Error('App observation is unavailable on this build.');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  let samples = 0;
  const invalid = 'Incomplete app report. Start a new observation.';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      let split = pending.indexOf('\n');
      while (split >= 0) {
        if (split > 512 * 1024) throw new Error(invalid);
        const report = JSON.parse(pending.slice(0, split));
        pending = pending.slice(split + 1);
        if (report.error) throw new Error(report.error);
        if (report.target?.name !== app.name)
          throw new Error('The selected app changed. Refresh the list and choose it again.');
        if (
          report.samples !== ++samples ||
          samples > seconds + 1 ||
          !Array.isArray(report.flows) ||
          report.flows.length > 256 ||
          report.target?.pid !== app.pid ||
          report.target?.instance !== app.instance
        )
          throw new Error(invalid);
        signal.throwIfAborted();
        onSample(report);
        split = pending.indexOf('\n');
      }
      if (pending.length > 512 * 1024) throw new Error(invalid);
    }
    if (!samples || pending) throw new Error(invalid);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function reviewFile(file: File, signal: AbortSignal) {
  const invalid = 'Choose a DevTools HAR or ProtoPeek JSON file with up to 2,000 entries (16 MiB).';
  if (file.size > 16 * 1024 * 1024) throw new Error(invalid);
  const text = await file.text();
  signal.throwIfAborted();
  let raw: { log?: { entries?: unknown[] }; entries?: unknown[]; skipped?: number };
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(invalid);
  }
  const source = raw?.log?.entries ?? raw?.entries;
  if (!Array.isArray(source) || source.length > 2000) throw new Error(invalid);
  const entries = source.map(project).filter((row): row is Measurement => Boolean(row));
  if (!entries.length)
    throw new Error(
      'No HTTP or HTTPS requests found. Start recording, reload the tab and export again.'
    );
  const skipped =
    source.length -
    entries.length +
    (typeof raw.skipped === 'number' && Number.isSafeInteger(raw.skipped) && raw.skipped > 0
      ? raw.skipped
      : 0);
  // Post only origin-level measurements. The source file stays in this tab.
  return post<SiteReport>('site', { entries, skipped }, signal);
}
