import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJSON } from './api';
import { type Action, type Operation, pendingChange, startChange } from './companion-change';
import { safeDownloadMessage } from './download-source';
import { setupPlatform, boundedText as text } from './extension-catalog';
import { library, managedIds } from './extension-library';
import { mediaIds } from './media-packs';

export const states = {
  available: 'Available',
  installed: 'Installed',
  external: 'On PATH',
  unavailable: 'Unavailable',
  invalid: 'Needs attention',
  incomplete: 'Incomplete',
};

export type Companion = {
  id: string;
  status: keyof typeof states;
  version: string;
  installBytes: number;
  canInstall: boolean;
  canRemove: boolean;
  helpers?: ('deno' | 'ffmpeg')[];
  message: string;
  sourceUrl?: string;
  path?: string;
  recoveryPath?: string;
};
type Tools = Record<string, Companion>;

function isMedia(id: string) {
  return mediaIds.some((name) => name === id);
}

function invalid(): never {
  throw new Error('Could not read companion status.');
}

function parseTool(value: unknown, id: string, row = false): Companion {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const t = value as Companion;
  const aria = id === 'aria2';
  const cloud = id === 'cloudflared';
  const media = isMedia(id);
  const cli = !aria && !cloud && !media;
  if (
    t.id !== id ||
    typeof t.status !== 'string' ||
    !Object.hasOwn(states, t.status) ||
    !text(t.version, 128) ||
    !text(t.message, 8192) ||
    !Number.isSafeInteger(t.installBytes) ||
    t.installBytes < 0 ||
    typeof t.canInstall !== 'boolean' ||
    typeof t.canRemove !== 'boolean' ||
    (t.status === 'incomplete' && !aria && !media) ||
    (t.status === 'external' && !cloud && !media) ||
    (t.canRemove && t.status !== 'installed' && t.status !== 'incomplete') ||
    (t.canInstall &&
      t.status !== 'available' &&
      t.status !== 'incomplete' &&
      !(aria && t.status === 'invalid') &&
      !(cloud && t.status === 'external') &&
      !(id === 'yt-dlp' && (t.status === 'installed' || t.status === 'external'))) ||
    (t.canInstall &&
      (!aria || t.installBytes > 0) &&
      (!t.installBytes || (!row && !t.sourceUrl))) ||
    (t.sourceUrl !== undefined &&
      (!text(t.sourceUrl, 2048) ||
        !/^https:\/\/[^\s/@\\]+\//.test(t.sourceUrl) ||
        (cloud &&
          !t.sourceUrl.startsWith(
            'https://github.com/cloudflare/cloudflared/releases/download/'
          )) ||
        (aria && !t.sourceUrl.startsWith('https://github.com/aria2/aria2/releases/download/')))) ||
    (t.path !== undefined && (!cli || t.status !== 'installed' || !text(t.path, 4096))) ||
    (t.recoveryPath !== undefined &&
      (!cli || t.status !== 'invalid' || !text(t.recoveryPath, 4096))) ||
    (t.helpers !== undefined &&
      (id !== 'yt-dlp' ||
        !Array.isArray(t.helpers) ||
        t.helpers.length > 2 ||
        new Set(t.helpers).size !== t.helpers.length ||
        !t.helpers.every((name) => name === 'deno' || name === 'ffmpeg')))
  )
    invalid();
  return t;
}

function inventory(value: unknown, ids: readonly string[]) {
  const data = value as { schemaVersion: number; tools: Companion[]; platform?: string };
  if (data?.schemaVersion !== 1 || !Array.isArray(data.tools) || data.tools.length !== ids.length)
    invalid();
  const tools: Tools = {};
  for (const tool of data.tools) {
    if (!ids.includes(tool?.id) || Object.hasOwn(tools, tool.id)) invalid();
    tools[tool.id] = parseTool(tool, tool.id, true);
  }
  return { tools, platform: setupPlatform(data.platform) };
}

function invalidate(previous: Tools, op: Operation) {
  if (!op.action) return {};
  const next = { ...previous };
  // An interrupted yt-dlp install may already have installed one of its helpers.
  for (const id of isMedia(op.id) ? mediaIds : [op.id]) delete next[id];
  return next;
}

export function useCompanions(detail?: string | null) {
  const [tools, setTools] = useState<Tools>({});
  const [platform, setPlatform] = useState<ReturnType<typeof setupPlatform>>();
  const [busy, setBusy] = useState<Operation>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState<Operation>();
  const active = useRef<Operation | undefined>(undefined);
  const returnTo = useRef('');
  // Get and Confirm disappear during a change. Restore keyboard focus only
  // if the user hasn't already moved to another control.
  useEffect(() => {
    if (busy || !returnTo.current) return;
    const row = document.getElementById(`extension-${returnTo.current}`);
    returnTo.current = '';
    if (document.activeElement !== document.body) return;
    const target =
      row?.querySelector('a') ??
      document.querySelector<HTMLElement>(
        '.pp-managed-extension, .pp-ext-filters [aria-pressed="true"]'
      );
    target?.focus();
  }, [busy]);
  const request = useCallback(
    async (id = detail ?? '', action?: Action) => {
      if (active.current) return;
      if (action && document.activeElement?.matches(':focus-visible')) returnTo.current = id;
      const change = action
        ? startChange(id, action, isMedia(id) ? 'media' : 'managed')
        : undefined;
      const op = change ?? { id, abort: new AbortController() };
      active.current = op;
      setBusy(op);
      setError('');
      setNotice('');
      setFailed(undefined);
      try {
        if (change) {
          const response = await change.result;
          if (active.current !== op) return;
          const updated = change.media
            ? inventory(response, mediaIds).tools
            : { [id]: parseTool(response, id) };
          setTools((previous) => ({ ...previous, ...updated }));
          const name = library.find((entry) => entry.id === id)?.name ?? id;
          if (action === 'remove' && !updated[id].canRemove) setNotice(`${name} removed.`);
          else if (action === 'install' && updated[id].status === 'installed')
            setNotice(`${name} installed.`);
          else setNotice(`${name} status refreshed.`);
        } else {
          const response = await fetchJSON<unknown>(
            `api/extensions/managed?${id ? `id=${encodeURIComponent(id)}` : 'view=library'}`,
            { cache: 'no-store', signal: op.abort.signal }
          );
          if (active.current !== op) return;
          if (id) setTools({ [id]: parseTool(response, id) });
          else {
            const next = inventory(response, managedIds);
            setTools(next.tools);
            setPlatform(next.platform);
          }
        }
      } catch (cause) {
        if (active.current === op) {
          setTools((previous) => invalidate(previous, op));
          setFailed(op);
          setError(safeDownloadMessage(cause instanceof Error ? cause.message : 'Check failed.'));
        }
      } finally {
        if (active.current === op) {
          active.current = undefined;
          setBusy(undefined);
        }
      }
    },
    [detail]
  );

  useEffect(() => {
    if (detail === null) return;
    if (pendingChange) {
      // Share the request and its cancel control, not the observer identity.
      // The same library instance can leave for a detail and return before
      // the original await completes. Only this visit may refresh its rows.
      const running = { ...pendingChange };
      active.current = running;
      setBusy(running);
      const refresh = (cause?: unknown) => {
        if (active.current !== running) return;
        active.current = undefined;
        void request();
        if (cause instanceof Error) {
          setFailed(running);
          setError(safeDownloadMessage(cause.message));
        }
      };
      void running.result.then(() => refresh(), refresh);
    } else void request();
    return () => {
      if (!active.current?.action) active.current?.abort.abort();
      active.current = undefined;
      returnTo.current = '';
    };
  }, [request, detail]);

  function stop() {
    const op = active.current;
    if (!op) return;
    op.abort.abort();
    active.current = undefined;
    setBusy(undefined);
    setTools((previous) => invalidate(previous, op));
    setFailed(op);
    setError('Stopped waiting. Refresh to check what finished.');
  }

  return { tools, platform, busy, error, failed, notice, request, stop };
}
