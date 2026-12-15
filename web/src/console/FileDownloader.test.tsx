import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  batchResultMessage,
  FileDownloader as Downloader,
  parseBatchSources,
  safeSourceLabel,
  transferProgressLabel,
} from './FileDownloader';
import type { TransferJob } from './transfer-api';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useNavigate: () => vi.fn(),
}));

const stoppedSnapshot = {
  observedAt: '2026-08-23T12:00:00Z',
  health: { ready: false, status: 'stopped', message: 'Downloader is stopped.' },
  config: {
    version: 1,
    downloadDirectory: '/home/shre/Downloads',
    maxActiveJobs: 4,
    maxQueuedJobs: 128,
    maxTrackedJobs: 512,
    maxConnectionsPerHost: 8,
    split: 8,
    minSplitSizeBytes: 1_048_576,
    maxDownloadBytesPerSecond: 0,
    minimumFreeDiskBytes: 536_870_912,
    continuePartialDownloads: true,
    autoRenameConflictingFiles: true,
    allowOverwriteExistingFiles: false,
    allowInsecureTls: false,
    userAgent: 'ProtoPeek',
  },
  metrics: {},
  jobs: [],
};

const runningSnapshot = {
  ...stoppedSnapshot,
  health: {
    ready: true,
    status: 'running',
    message: 'Downloader is ready.',
    engineVersion: '1.37.0',
  },
  metrics: { activeCount: 1, totalCount: 1, bytesPerSecond: 1_048_576 },
  jobs: [
    {
      id: 'abcdef1234',
      name: 'archive.tar.gz',
      status: 'downloading',
      source: 'https://example.test/archive.tar.gz?token=secret&part=1',
      outputPath: '/home/shre/Downloads/archive.tar.gz',
      totalBytes: 10_485_760,
      completedBytes: 5_242_880,
      progressPercent: 50,
      bytesPerSecond: 1_048_576,
      connections: 4,
      etaSeconds: 5,
    },
  ],
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  // biome-ignore lint/suspicious/noDocumentCookie: jsdom does not expose Cookie Store.
  document.cookie = '_protopeek_csrf_token=; Max-Age=0; path=/';
});

describe('Downloader', () => {
  it('filters by visible file name without searching private source parameters or stopping observations', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () =>
      Response.json({
        ...runningSnapshot,
        jobs: [...runningSnapshot.jobs, { id: 'saved', status: 'completed', name: 'Cover.JPG' }],
      })
    );
    vi.stubGlobal('fetch', fetcher);
    render(<Downloader />);
    await act(async () => {});
    const find = screen.getByLabelText('Find a download');
    fireEvent.change(find, { target: { value: 'cover' } });
    expect(screen.getByText('Cover.JPG')).toBeVisible();
    expect(screen.queryByText('archive.tar.gz')).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(1050));
    expect(fetcher).toHaveBeenCalledTimes(2);
    fireEvent.change(find, { target: { value: 'secret' } });
    expect(screen.getByText('No matching downloads')).toBeVisible();
    fireEvent.change(find, { target: { value: '' } });
    expect(screen.getByText('archive.tar.gz')).toBeVisible();
  });
  it('saves only the engine preference, reports the actual runtime and switches back after stopping', async () => {
    let running = false;
    let aria2Path = '';
    const revisions = ['a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64)];
    const patches: unknown[] = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/config')) {
        const patch = JSON.parse(String(init?.body));
        patches.push(patch);
        aria2Path = patch.aria2Path;
        return Response.json({ aria2Path });
      }
      if (url.endsWith('/start') || url.endsWith('/stop')) {
        running = url.endsWith('/start');
        return new Response(null, { status: 204 });
      }
      return Response.json({
        ...stoppedSnapshot,
        configRevision: revisions[patches.length],
        config: { ...stoppedSnapshot.config, aria2Path },
        health: running
          ? { ...runningSnapshot.health, engine: 'aria2', binaryPath: aria2Path }
          : stoppedSnapshot.health,
      });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<Downloader />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose engine: Automatic' }));
    expect(await screen.findByText(/Automatic · New queues/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Custom aria2c'), {
      target: { value: ' /opt/aria2c ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Require aria2' }));
    expect(await screen.findByText('aria2 configured · /opt/aria2c')).toBeVisible();
    expect(patches).toEqual([{ expectedRevision: revisions[0], aria2Path: '/opt/aria2c' }]);
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('/start'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Restore saved queue' }));
    expect(await screen.findByText(/aria2 1.37.0 · up to 8 connections/)).toBeVisible();
    expect(screen.queryByLabelText('Custom aria2c')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save queue and stop' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use automatic' }));
    expect(await screen.findByText(/Automatic · New queues/)).toBeVisible();
    expect(patches[1]).toEqual({ expectedRevision: revisions[1], aria2Path: '' });
  });

  it('keeps a malformed single source local and never starts the engine', async () => {
    const fetcher = vi.fn(async () => Response.json(stoppedSnapshot));
    vi.stubGlobal('fetch', fetcher);
    render(<Downloader />);
    await screen.findByText('No downloads yet');
    fireEvent.change(screen.getByLabelText(/URLs/), {
      target: { value: 'https://user:private@example.test/file?token=a' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start download' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/without a username or password/);
    expect(screen.getByRole('alert')).not.toHaveTextContent('private');
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('inspects only visible jobs, redacts failure details, and removes a failed built-in job', async () => {
    const base = runningSnapshot.jobs[0];
    const jobs = [
      { ...base, status: 'paused' },
      {
        ...base,
        id: 'bb',
        name: 'bad.zip',
        status: 'failed',
        errorMessage: `Get "${base.source}": refused`,
        retryAvailable: false,
      },
    ];
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/cancel')) {
        jobs.pop();
        return new Response(null, { status: 204 });
      }
      return Response.json({
        ...runningSnapshot,
        health: { ...runningSnapshot.health, engine: 'native' },
        jobs,
      });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<Downloader />);
    fireEvent.click(await screen.findByRole('button', { name: 'Active 0' }));
    expect(screen.getByText('No active downloads')).toBeVisible();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Failed 1' }));
    fireEvent.click(screen.getByText('bad.zip'));
    const details = screen.getByRole('complementary', { name: 'bad.zip' });
    expect(details).toHaveTextContent('Get "https://example.test/archive.tar.gz": refused');
    expect(details).not.toHaveTextContent('token=secret');
    fireEvent.click(within(details).getByRole('button', { name: 'Remove job' }));
    expect(await screen.findByText('No failed downloads')).toBeVisible();
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringMatching(/\/cancel$/),
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ id: 'bb' }) })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Paused 1' }));
    fireEvent.click(screen.getByText(base.name));
    expect(screen.getByRole('complementary', { name: base.name })).toBeVisible();
  });

  it('keeps checksum evidence visible and withholds the handoff on a mismatch', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...runningSnapshot,
          jobs: [
            {
              ...runningSnapshot.jobs[0],
              status: 'completed',
              verificationStatus: 'mismatch',
              expectedSha256: 'a'.repeat(64),
              actualSha256: 'b'.repeat(64),
            },
          ],
        })
      )
    );
    render(<Downloader />);
    fireEvent.click(await screen.findByRole('button', { name: 'Failed 1' }));
    expect(screen.getByRole('button', { name: 'Completed 0' })).toBeVisible();
    fireEvent.click(screen.getByText('checksum error'));
    const details = await screen.findByRole('complementary');
    expect(details).toHaveTextContent(/Mismatch/);
    expect(details).toHaveTextContent('a'.repeat(64));
    expect(details).toHaveTextContent('b'.repeat(64));
    expect(screen.queryByLabelText(/Choose file for local transfer/)).not.toBeInTheDocument();
  });

  it('identifies the built-in engine and does not claim aria2 is running', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...runningSnapshot,
          health: { ...runningSnapshot.health, engine: 'native' },
        })
      )
    );
    render(<Downloader />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose engine: Built-in HTTP' }));
    expect(await screen.findByText('Built-in engine · one connection per transfer')).toBeVisible();
    expect(screen.queryByText(/aria2 1\.37\.0/)).not.toBeInTheDocument();
  });

  it('explains native retry without implying that partial data is deleted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...runningSnapshot,
          health: { ...runningSnapshot.health, engine: 'native' },
          jobs: [{ ...runningSnapshot.jobs[0], status: 'failed', retryAvailable: true }],
        })
      )
    );
    render(<Downloader />);
    fireEvent.click(await screen.findByText('archive.tar.gz'));
    expect(
      await screen.findByText(
        'Retry resumes when safe; otherwise it preserves the partial in the download folder and starts over.'
      )
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry archive.tar.gz' })).toHaveAttribute(
      'title',
      'Resumes when safe; otherwise preserves the partial and starts over.'
    );
  });

  it('shows preserved partial paths and sizes even while the engine is stopped', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...stoppedSnapshot,
          preservedPartials: [
            {
              path: '/downloads/.protopeek-deadbeef-kept.part',
              sizeBytes: 1024,
              jobId: 'deadbeef',
            },
          ],
        })
      )
    );
    render(<Downloader />);
    const section = await screen.findByText('Preserved partial files (1)');
    fireEvent.click(section);
    expect(screen.getByText('/downloads/.protopeek-deadbeef-kept.part')).toBeVisible();
    expect(screen.getByText(/1\.0 KiB/)).toBeVisible();
    expect(screen.getByText(/ProtoPeek does not delete them/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Copy preserved file 1 path' })).toBeVisible();
  });

  it('confirms forgetting only a preserved record, then refreshes the list', async () => {
    const path = '/downloads/.protopeek-deadbeef-kept.part';
    let forgotten = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/preserved/forget')) {
        expect(JSON.parse(String(init?.body))).toEqual({ path });
        forgotten = true;
        return new Response(null, { status: 204 });
      }
      return Response.json({
        ...stoppedSnapshot,
        preservedPartials: forgotten ? [] : [{ path, sizeBytes: 1024, jobId: 'deadbeef' }],
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<Downloader />);
    fireEvent.click(await screen.findByText('Preserved partial files (1)'));
    fireEvent.click(screen.getByRole('button', { name: 'Forget preserved file 1 record' }));
    expect(screen.getByText('The file stays on disk and may still occupy storage.')).toBeVisible();
    expect(forgotten).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Forget record only' }));
    expect(await screen.findByText('Record forgotten. The file remains on disk.')).toBeVisible();
    expect(screen.queryByText('Preserved partial files (1)')).not.toBeInTheDocument();
  });

  it('keeps the bounded empty results region reachable by keyboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(stoppedSnapshot))
    );
    render(<Downloader />);
    await screen.findByText('No downloads yet');
    const results = screen.getByRole('region', { name: 'Transfer queue results' });
    results.focus();
    expect(results).toHaveFocus();
    expect(results).toHaveTextContent('No downloads yet');
  });

  it('retains queue pages across refresh, clamps removed rows, and resets a changed filter', async () => {
    let jobs = Array.from({ length: 125 }, (_, index) => ({
      ...runningSnapshot.jobs[0],
      id: `job-${index + 1}`,
      name: `File ${index + 1}`,
      status: 'completed',
    }));
    const fetchMock = vi.fn(async () => Response.json({ ...stoppedSnapshot, jobs }));
    vi.stubGlobal('fetch', fetchMock);
    render(<Downloader />);
    await screen.findByText('125 results');
    const queue = within(screen.getByRole('region', { name: 'Transfers' }));
    expect(queue.getAllByRole('article')).toHaveLength(50);
    fireEvent.click(queue.getByRole('button', { name: 'Next' }));
    fireEvent.click(queue.getByRole('button', { name: 'Next' }));
    expect(queue.getByText('Page 3 of 3')).toBeVisible();
    expect(queue.getAllByRole('article')).toHaveLength(25);

    jobs = jobs.map((job) => ({ ...job, name: `${job.name} refreshed` }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Downloader state' }));
    await queue.findByText('File 101 refreshed');
    expect(queue.getByText('Page 3 of 3')).toBeVisible();

    jobs = jobs.slice(0, 60);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Downloader state' }));
    await queue.findByText('60 results');
    expect(queue.getByText('Page 2 of 2')).toBeVisible();
    expect(queue.getAllByRole('article')).toHaveLength(10);
    expect(queue.getByText('File 51 refreshed')).toBeVisible();
    expect(queue.getByRole('button', { name: 'Next' })).toBeDisabled();

    fireEvent.click(
      within(queue.getByRole('navigation', { name: 'Filter transfers' })).getByRole('button', {
        name: /completed/i,
      })
    );
    expect(queue.getByText('Page 1 of 2')).toBeVisible();
    expect(queue.getAllByRole('article')).toHaveLength(50);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('shows saved completions while stopped and removes only their history', async () => {
    let forgotten = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/forget')) {
        forgotten = true;
        return new Response(null, { status: 204 });
      }
      return Response.json({
        ...stoppedSnapshot,
        jobs: forgotten
          ? []
          : [
              {
                ...runningSnapshot.jobs[0],
                status: 'completed',
                historical: true,
                completedAt: '2026-09-06T12:00:00Z',
              },
            ],
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<Downloader />);
    fireEvent.click(await screen.findByText('archive.tar.gz'));
    expect(await screen.findByText('Saved completion')).toBeInTheDocument();
    expect(screen.getByText(/file has not been rechecked/)).toBeInTheDocument();
    expect(screen.getByText(/downloaded file stays on disk/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove history' }));
    await waitFor(() => expect(screen.queryByText('Saved completion')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/forget'))).toBe(true);
  });

  it('shows unknown-size progress honestly', () => {
    expect(
      transferProgressLabel({
        status: 'downloading',
        totalBytes: 0,
        progressPercent: 0,
      } as TransferJob)
    ).toBe('Size unknown');
    expect(
      transferProgressLabel({
        status: 'completed',
        totalBytes: 0,
        progressPercent: 0,
      } as TransferJob)
    ).toBe('100%');
  });

  it('restores saved work without requiring a new download URL', async () => {
    let started = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/start')) {
        started = true;
        return Response.json({});
      }
      return Response.json(started ? runningSnapshot : stoppedSnapshot);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<Downloader />);
    fireEvent.click(await screen.findByRole('button', { name: 'Restore saved queue' }));
    expect(await screen.findByText('archive.tar.gz')).toBeVisible();
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/batch'))).toBe(false);
  });

  it('refreshes actionable engine health when restoring the queue fails', async () => {
    let attempted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/start')) {
          attempted = true;
          return new Response('Transfer operation failed', { status: 500 });
        }
        return Response.json({
          ...stoppedSnapshot,
          health: attempted
            ? {
                ready: false,
                status: 'failed',
                message: 'Finish the built-in queue before switching engines.',
              }
            : stoppedSnapshot.health,
        });
      })
    );
    render(<Downloader />);
    fireEvent.click(await screen.findByRole('button', { name: 'Restore saved queue' }));
    expect(
      await screen.findByText('Finish the built-in queue before switching engines.')
    ).toBeVisible();
  });
  it('renders the truthful stopped state without starting the engine on load', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json(stoppedSnapshot)
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<Downloader />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Downloads' })).toBeVisible();
    expect(await screen.findByText('No downloads yet')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('GET');
  });

  it('updates active progress and stops observing once all jobs complete', async () => {
    const completed = {
      ...runningSnapshot,
      jobs: [{ ...runningSnapshot.jobs[0], status: 'completed', progressPercent: 100 }],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(runningSnapshot))
      .mockImplementation(async () => Response.json(completed));
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers();
    await act(async () => {
      render(<Downloader />);
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('completed')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('suspends observation while hidden and aborts the read on leaving without stopping downloads', async () => {
    let hidden = false;
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
      hidden ? 'hidden' : 'visible'
    );
    let signal: AbortSignal | undefined;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(runningSnapshot))
      .mockImplementation((_input, init) => {
        signal = init.signal;
        return new Promise((_resolve, reject) =>
          signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        );
      });
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers();
    const view = render(<Downloader />);
    await act(async () => {});
    hidden = true;
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    hidden = false;
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    view.unmount();
    expect(signal?.aborted).toBe(true);
    expect(fetchMock.mock.calls.every((call) => call[1]?.method === 'GET')).toBe(true);
  });

  it('uses one explicit submit to start the external engine, add the URL, and show real queue state', async () => {
    // biome-ignore lint/suspicious/noDocumentCookie: jsdom does not expose Cookie Store.
    document.cookie = '_protopeek_csrf_token=download-token; path=/';
    let snapshotReads = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/api/transfers/snapshot')) {
        snapshotReads += 1;
        return Response.json(snapshotReads === 1 ? stoppedSnapshot : runningSnapshot);
      }
      if (path.endsWith('/api/transfers/start')) return Response.json({});
      if (path.endsWith('/api/transfers/batch')) {
        return Response.json({
          requestedCount: 1,
          queuedCount: 1,
          failedCount: 0,
          results: [{ index: 0, queued: true, id: 'abcdef1234' }],
        });
      }
      return new Response('unexpected request', { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<Downloader />);
    await screen.findByText('No downloads yet');
    fireEvent.change(screen.getByLabelText(/URLs/), {
      target: { value: 'https://example.test/archive.tar.gz?token=secret&part=1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start download' }));

    const row = await screen.findByText('archive.tar.gz');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    fireEvent.click(row);
    expect(await screen.findByText('Queued 1 download.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Downloader state' }));
    await waitFor(() => expect(snapshotReads).toBeGreaterThanOrEqual(3));
    expect(screen.getByText('Queued 1 download.')).toBeVisible();
    fireEvent.change(screen.getByLabelText(/URLs/), {
      target: { value: 'https://example.test/new' },
    });
    expect(screen.queryByText('Queued 1 download.')).not.toBeInTheDocument();
    expect(screen.getAllByText('https://example.test/archive.tar.gz').length).toBeGreaterThan(0);
    const mutationCalls = fetchMock.mock.calls.filter(
      (call) => (call[1] as RequestInit | undefined)?.method === 'POST'
    );
    expect(mutationCalls).toHaveLength(2);
    for (const call of mutationCalls) {
      expect(new Headers((call[1] as RequestInit).headers).get('x-protopeek-csrf-token')).toBe(
        'download-token'
      );
    }
    expect(JSON.parse(String((mutationCalls[1]?.[1] as RequestInit).body))).toEqual({
      jobs: [{ sources: ['https://example.test/archive.tar.gz?token=secret&part=1'] }],
    });
    expect(screen.getByText('50%')).toBeVisible();
    expect(screen.getByRole('complementary')).toHaveTextContent('Connections');
    fireEvent.click(row);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('withholds credentials, every query value, fragments, and malformed sources before display', () => {
    expect(safeSourceLabel('https://user:pass@example.test/a?token=secret&part=1')).toBe(
      'https://example.test/a'
    );
    expect(safeSourceLabel('not-a-url private-secret')).toBe(
      'Source hidden because the engine returned an invalid URL.'
    );
  });

  it('disables retry when exact private options are unavailable and explains the safe next step', async () => {
    const failedSnapshot = {
      ...runningSnapshot,
      metrics: { failedCount: 1, totalCount: 1 },
      jobs: [
        {
          ...runningSnapshot.jobs[0],
          status: 'failed',
          retryAvailable: false,
          retryUnavailableReason:
            'Exact retry options are unavailable. Queue a new job and re-enter any required headers.',
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(failedSnapshot))
    );

    render(<Downloader />);
    fireEvent.click(await screen.findByText('archive.tar.gz'));

    expect(screen.getByRole('button', { name: 'Retry archive.tar.gz' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled();
    expect(
      screen.getByText(
        'Exact retry options are unavailable. Queue a new job and re-enter any required headers.'
      )
    ).toBeVisible();
  });

  it('does not offer Resume for an ordinary queued job', async () => {
    const queuedSnapshot = {
      ...runningSnapshot,
      metrics: { activeCount: 0, queuedCount: 1, totalCount: 1, bytesPerSecond: 0 },
      jobs: [{ ...runningSnapshot.jobs[0], status: 'queued', bytesPerSecond: 0 }],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(queuedSnapshot))
    );

    render(<Downloader />);
    await screen.findAllByText('archive.tar.gz');

    expect(screen.queryByRole('button', { name: 'Resume archive.tar.gz' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel archive.tar.gz' })).toBeVisible();
  });

  it('surfaces a queued-but-not-durable warning without pretending the add failed', async () => {
    let snapshotReads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith('/api/transfers/snapshot')) {
          snapshotReads += 1;
          return Response.json(snapshotReads === 1 ? stoppedSnapshot : runningSnapshot);
        }
        if (path.endsWith('/api/transfers/start')) return Response.json({});
        if (path.endsWith('/api/transfers/batch')) {
          return Response.json({
            requestedCount: 1,
            queuedCount: 1,
            failedCount: 0,
            results: [{ index: 0, queued: true, id: 'abcdef1234' }],
            persistenceWarning: 'Transfer queued, but resumable state was not saved.',
          });
        }
        return new Response('unexpected request', { status: 500 });
      })
    );

    render(<Downloader />);
    await screen.findByText('No downloads yet');
    fireEvent.change(screen.getByLabelText(/URLs/), {
      target: { value: 'https://example.test/archive.tar.gz' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start download' }));

    expect(
      await screen.findByText('Transfer queued, but resumable state was not saved.')
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('surfaces a pause persistence warning after refreshing the real queue state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith('/api/transfers/snapshot')) return Response.json(runningSnapshot);
        if (path.endsWith('/api/transfers/pause') && init?.method === 'POST') {
          return Response.json({
            persistenceWarning: 'Queue changed, but resumable state was not saved.',
          });
        }
        return new Response('unexpected request', { status: 500 });
      })
    );

    render(<Downloader />);
    await screen.findAllByText('archive.tar.gz');
    fireEvent.click(screen.getByRole('button', { name: 'Pause archive.tar.gz' }));

    expect(
      await screen.findByText('Queue changed, but resumable state was not saved.')
    ).toBeVisible();
  });

  it('surfaces a bounded API failure instead of inventing queue data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          new Response('transfer service unavailable', { status: 503 })
      )
    );

    render(<Downloader />);

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('transfer service unavailable')
    );
    expect(screen.getByText('Queue unavailable')).toBeVisible();
    expect(screen.queryByText(/Stopped/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/URLs/), {
      target: { value: 'https://example.test/a' },
    });
    expect(screen.getByRole('button', { name: 'Start download' })).toBeDisabled();
  });

  it('lazily reveals advanced batch options, masks headers, and reports partial success safely', async () => {
    // biome-ignore lint/suspicious/noDocumentCookie: jsdom does not expose Cookie Store.
    document.cookie = '_protopeek_csrf_token=batch-token; path=/';
    let snapshotReads = 0;
    const secret = 'Bearer private-credential';
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/api/transfers/snapshot')) {
        snapshotReads += 1;
        return Response.json(snapshotReads === 1 ? stoppedSnapshot : runningSnapshot);
      }
      if (path.endsWith('/api/transfers/start')) return Response.json({});
      if (path.endsWith('/api/transfers/batch')) {
        return Response.json(
          {
            requestedCount: 2,
            queuedCount: 1,
            failedCount: 1,
            results: [
              { index: 0, queued: true, id: 'abcdef1234' },
              { index: 1, queued: false, failureCode: 'queue_full' },
            ],
          },
          { status: 207 }
        );
      }
      return new Response('unexpected request', { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<Downloader />);
    await screen.findByText('No downloads yet');
    expect(screen.getByLabelText('Destination folder')).toBeVisible();
    expect(screen.queryByLabelText('Expected SHA-256')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    expect(await screen.findByLabelText('Expected SHA-256')).toBeVisible();
    expect(
      screen.getByText(/Values are masked, then kept privately on this device for retries/)
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText(/URLs/), {
      target: { value: 'https://example.test/one\nhttps://example.test/two' },
    });
    fireEvent.change(screen.getByLabelText('Destination folder'), {
      target: { value: '/tmp/downloads' },
    });
    fireEvent.change(screen.getByLabelText('User-Agent override'), {
      target: { value: 'ProtoPeek batch/1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add header' }));
    fireEvent.change(screen.getByLabelText('Header 1 name'), {
      target: { value: 'Authorization' },
    });
    const valueInput = screen.getByLabelText('Header 1 value');
    expect(valueInput).toHaveAttribute('type', 'password');
    fireEvent.change(valueInput, { target: { value: secret } });
    fireEvent.click(screen.getByRole('button', { name: 'Queue 2 downloads' }));

    expect(
      await screen.findByText(
        'Queued 1 of 2 independent downloads. 1 not queued: queue capacity reached (1).'
      )
    ).toBeVisible();
    expect(screen.queryByText(secret)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Header 1 value')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/URLs/)).toHaveValue('https://example.test/two');
    const batchCall = fetchMock.mock.calls.find(([input]) =>
      new URL(String(input)).pathname.endsWith('/api/transfers/batch')
    );
    const body = JSON.parse(String(batchCall?.[1]?.body));
    expect(body.jobs).toEqual([
      {
        sources: ['https://example.test/one'],
        destinationDirectory: '/tmp/downloads',
        headers: [{ name: 'Authorization', value: secret }],
        userAgent: 'ProtoPeek batch/1',
      },
      {
        sources: ['https://example.test/two'],
        destinationDirectory: '/tmp/downloads',
        headers: [{ name: 'Authorization', value: secret }],
        userAgent: 'ProtoPeek batch/1',
      },
    ]);
  });

  it('backs Pause all with the explicit global queue endpoint', async () => {
    // biome-ignore lint/suspicious/noDocumentCookie: jsdom does not expose Cookie Store.
    document.cookie = '_protopeek_csrf_token=queue-token; path=/';
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/api/transfers/snapshot')) return Response.json(runningSnapshot);
      if (path.endsWith('/api/transfers/pause-all')) return new Response(null, { status: 204 });
      return new Response('unexpected request', { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<Downloader />);
    await screen.findAllByText('archive.tar.gz');
    fireEvent.click(screen.getByRole('button', { name: 'Pause all' }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) =>
          new URL(String(input)).pathname.endsWith('/api/transfers/pause-all')
        )
      ).toBe(true)
    );
    const pauseCall = fetchMock.mock.calls.find(([input]) =>
      new URL(String(input)).pathname.endsWith('/api/transfers/pause-all')
    );
    expect(pauseCall?.[1]?.body).toBeUndefined();
    expect(new Headers(pauseCall?.[1]?.headers).get('x-protopeek-csrf-token')).toBe('queue-token');
  });
});

describe('Downloader batch helpers', () => {
  it('keeps each non-empty line independent and produces credential-free summaries', () => {
    expect(parseBatchSources(' https://example.test/one \n\nhttps://example.test/two ')).toEqual([
      'https://example.test/one',
      'https://example.test/two',
    ]);
    const message = batchResultMessage({
      requestedCount: 2,
      queuedCount: 1,
      failedCount: 1,
      persistenceWarning: '',
      results: [
        { index: 0, queued: true, id: 'aabbccdd', failureCode: '', persistenceWarning: '' },
        { index: 1, queued: false, id: '', failureCode: 'engine_rejected', persistenceWarning: '' },
      ],
    });
    expect(message).toBe(
      'Queued 1 of 2 independent downloads. 1 not queued: The downloader rejected the job (1).'
    );
    expect(message).not.toContain('example.test');
  });

  it('explains headers reserved by the built-in engine', () => {
    const message = batchResultMessage({
      requestedCount: 1,
      queuedCount: 0,
      failedCount: 1,
      persistenceWarning: '',
      results: [
        { index: 0, queued: false, id: '', failureCode: 'managed_header', persistenceWarning: '' },
      ],
    });
    expect(message).toContain('remove Range, If-Range and Accept-Encoding headers');
  });
});
