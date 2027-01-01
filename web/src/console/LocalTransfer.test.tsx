import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocalTransfer } from './LocalTransfer';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useLocation: () => undefined,
}));
const stopped = {
  running: false,
  name: '',
  directory: '',
  fingerprint: '',
  addresses: [],
  peers: [],
  jobs: [],
  warning: '',
};
const running = {
  ...stopped,
  running: true,
  name: 'Workstation',
  directory: '/downloads',
  fingerprint: 'a'.repeat(64),
  peers: [{ id: 'b'.repeat(64), name: 'Laptop', address: '192.168.1.2:53318' }],
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('copies the completed raw CID without opening a gateway or starting another transfer', async () => {
  const rawCid = 'bafkreif2pall7dybz7vecqka3zo24irdwabwdi4wc55jznaq75q7eaavvu';
  const job = {
    id: 'one',
    state: 'completed',
    peer: 'Peer',
    name: 'example',
    direction: 'receive',
    size: 3,
    bytes: 3,
    sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    rawCid,
  };
  const request = vi.fn(async () =>
    Response.json({ ...running, jobs: [job, { ...job, id: 'two', state: 'failed' }] })
  );
  vi.stubGlobal('fetch', request);
  const writeText = vi.fn();
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  render(<LocalTransfer />);
  fireEvent.click(await screen.findByText(/of received file/));
  fireEvent.click(screen.getByRole('button', { name: 'Copy raw CID' }));
  expect(await screen.findByText('Raw CID copied.')).toBeVisible();
  expect(writeText).toHaveBeenCalledWith(rawCid);
  expect(request).toHaveBeenCalledOnce();
});

it('stays off until a receive folder is chosen and sharing is enabled', async () => {
  const fetch = vi.fn(async (_url: string, init: RequestInit) => ({
    ok: true,
    json: async () => (JSON.parse(String(init.body)).directory ? running : stopped),
  }));
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  const enable = await screen.findByRole('button', { name: 'Enable local transfer' });
  expect(enable).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Receive folder'), { target: { value: '/downloads' } });
  fireEvent.click(enable);
  expect(await screen.findByText('Discoverable')).toBeVisible();
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/start'))).toBe(true);
});

it('stages files offline, then starts with a suggested folder without picking a peer or sending', async () => {
  const fetcher = vi.fn(async (url: string, _init: RequestInit) =>
    Response.json(url.endsWith('/start') ? running : { ...stopped, directory: '/downloads' })
  );
  vi.stubGlobal('fetch', fetcher);
  render(<LocalTransfer />);
  const name = await screen.findByLabelText<HTMLInputElement>('Device name');
  expect(name.value.trim()).not.toEqual('');
  fireEvent.change(screen.getByLabelText(/Select files to send/), {
    target: { files: [new File(['data'], 'staged.txt')] },
  });
  expect(fetcher).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Enable local transfer' }));
  expect(await screen.findByRole('button', { name: 'Send 1 file' })).toBeDisabled();
  expect(screen.getByText('staged.txt')).toBeVisible();
  expect(fetcher.mock.calls).toHaveLength(2);
  expect(JSON.parse(String(fetcher.mock.calls[1][1].body))).toEqual({
    name: name.value,
    directory: '/downloads',
  });
});

it.each([
  true,
  false,
])('decides an incoming offer only on explicit approval or decline (accept=%s)', async (accept) => {
  const offer = {
    id: 'offer1',
    name: 'trace.pcap',
    peer: 'Laptop (192.168.1.2)',
    size: 100,
    bytes: 0,
    direction: 'receive',
    state: 'pending',
    started: new Date().toISOString(),
  };
  const fetch = vi.fn(async () => ({
    ok: true,
    json: async () => ({ ...running, jobs: [offer] }),
  }));
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  const offerCard = await screen.findByRole('region', { name: 'Incoming file' });
  expect(offerCard).toHaveTextContent('Laptop (192.168.1.2) wants to send trace.pcap');
  expect(offerCard).toHaveTextContent('100 B · Save into /downloads');
  expect(screen.queryByRole('heading', { name: /Transfers/ })).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: accept ? 'Accept file' : 'Decline' }));
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/decide'),
      expect.objectContaining({ body: JSON.stringify({ id: 'offer1', accept }) })
    )
  );
});

it('offers manual connection when discovery is unavailable and selects the verified peer without sending', async () => {
  const address = '[fd00::12]:53318';
  const fingerprint = 'b'.repeat(64);
  const manual = {
    ...running,
    warning: 'Multicast discovery unavailable.',
    addresses: ['[fd00::11]:53318'],
  };
  const fetcher = vi.fn(async (url: string, _init: RequestInit) =>
    Response.json({
      ...manual,
      peers: url.endsWith('/connect') ? [{ ...running.peers[0], address }] : [],
    })
  );
  vi.stubGlobal('fetch', fetcher);
  render(<LocalTransfer />);
  expect(await screen.findByText('Sharing on')).toBeVisible();
  expect(screen.queryByText('Discoverable')).not.toBeInTheDocument();
  expect(screen.getByText(`[fd00::11]:53318#${running.fingerprint}`)).toBeVisible();
  fireEvent.change(screen.getByLabelText(/Select files to send/), {
    target: { files: [new File(['a'], 'example.zip')] },
  });
  fireEvent.change(screen.getByLabelText('Receiver connection'), {
    target: { value: `${address}#${fingerprint}` },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Connect device' }));
  expect(await screen.findByText(`To Laptop · ${address}`)).toBeVisible();
  expect(screen.getByLabelText('Receiver connection')).not.toBeVisible();
  fireEvent.click(screen.getByText(/Compare fingerprint/));
  expect(screen.getByText(fingerprint)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeEnabled();
  expect(screen.getByLabelText('Receiver connection')).toHaveValue('');
  expect(fetcher).toHaveBeenCalledWith(
    expect.stringMatching(/\/connect$/),
    expect.objectContaining({ body: JSON.stringify({ address, fingerprint }) })
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText('Connect manually'));
  fireEvent.change(screen.getByLabelText('Receiver connection'), { target: { value: 'new' } });
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeDisabled();
});

it('requires re-selection after a discovered recipient disappears, even when it comes back', async () => {
  vi.useFakeTimers();
  let peers = running.peers;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ...running, peers }))
  );
  render(<LocalTransfer />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /Laptop 192/ }));
  fireEvent.change(screen.getByLabelText(/Select files to send/), {
    target: { files: [new File(['data'], 'report.txt')] },
  });
  peers = [];
  await act(async () => vi.advanceTimersByTimeAsync(4000));
  expect(screen.getByRole('alert')).toHaveTextContent('Recipient no longer listed');
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeDisabled();
  peers = running.peers;
  await act(async () => vi.advanceTimersByTimeAsync(4000));
  expect(screen.getByRole('button', { name: /Laptop 192/, pressed: false })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeDisabled();
});

it('reviews dropped and selected files, then retries only those without a delivery receipt', async () => {
  const sends: BodyInit[] = [];
  const first = new File(['1'], 'ready.zip');
  const second = new File(['2'], 'next.zip');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (!url.includes('/send?')) return Response.json(running);
      if (init.body) sends.push(init.body);
      return Response.json({ sent: sends.length !== 2 });
    })
  );
  render(<LocalTransfer />);
  fireEvent.click(await screen.findByRole('button', { name: /Laptop 192/ }));
  fireEvent.drop(screen.getByLabelText(/Select files to send/), {
    dataTransfer: { files: [first, new File(['x'], 'private.zip')] },
  });
  fireEvent.change(screen.getByLabelText(/Add more files/), { target: { files: [second] } });
  fireEvent.click(screen.getByRole('button', { name: 'Remove private.zip' }));
  expect(sends).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Send 2 files' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Delivery unconfirmed');
  expect(sends).toEqual([first, second]);
  expect(screen.queryByText('ready.zip')).not.toBeInTheDocument();
  expect(screen.getByText('next.zip')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Send 1 file' }));
  expect(await screen.findByText('Files received and checksums matched.')).toBeVisible();
  expect(sends).toEqual([first, second, second]);
});

it('streams selected File bytes only after a receiver is chosen', async () => {
  const fetch = vi.fn(async (url: string) =>
    Response.json(url.includes('/send?') ? { sent: true } : running)
  );
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await screen.findByText('Discoverable');
  const file = new File(['evidence'], 'capture.txt');
  fireEvent.change(screen.getByLabelText(/Select files to send/), { target: { files: [file] } });
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Laptop 192/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Send 1 file' }));
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/send?'),
      expect.objectContaining({ body: file, method: 'POST' })
    )
  );
  expect(await screen.findByText('Files received and checksums matched.')).toBeVisible();
});

it('recovers an unavailable initial snapshot without pretending sharing is enabled', async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error('Local transfer is disabled for this host.'))
    .mockResolvedValue({ ok: true, json: async () => stopped });
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Local transfer is disabled');
  expect(screen.getByText('Unavailable')).toBeVisible();
  expect(screen.queryByText('Loading local transfer…')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Enable local transfer' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry connection' }));
  expect(await screen.findByRole('button', { name: 'Enable local transfer' })).toBeDisabled();
  expect(screen.getByText('Offline')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(fetch.mock.calls).toHaveLength(2);
  expect(fetch.mock.calls.every(([url]) => String(url).endsWith('/snapshot'))).toBe(true);
});

it('cancels the active file upload and keeps unsent files available to retry', async () => {
  let uploadSignal: AbortSignal | undefined;
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes('/send?')) {
      uploadSignal = init.signal as AbortSignal;
      return new Promise((_resolve, reject) => {
        uploadSignal?.addEventListener('abort', () =>
          reject(new DOMException('Cancelled', 'AbortError'))
        );
      });
    }
    return { ok: true, json: async () => running };
  });
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await screen.findByText('Discoverable');
  fireEvent.click(screen.getByRole('button', { name: /Laptop 192/ }));
  fireEvent.change(screen.getByLabelText(/Select files to send/), {
    target: { files: [new File(['owned fixture'], 'trace.pcap')] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send 1 file' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel sending' }));
  expect(uploadSignal?.aborted).toBe(true);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Sending cancelled. Completed files remain on the receiver.'
  );
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeEnabled();
  const uploads = fetch.mock.calls.filter(([url]) => url.includes('/send?'));
  expect(uploads).toHaveLength(1);
  const key = new Headers(uploads[0][1].headers).get('X-ProtoPeek-Send');
  expect(key).toHaveLength(36);
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/cancel$/),
    expect.objectContaining({ keepalive: true, body: JSON.stringify({ sendKey: key }) })
  );
  expect(screen.queryByText('Files received and checksums matched.')).not.toBeInTheDocument();
});

it('rejects ambiguous manual invitations without contacting a peer', async () => {
  const fetch = vi.fn(async () => ({ ok: true, json: async () => running }));
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await screen.findByText('Discoverable');
  fireEvent.click(screen.getByText('Connect manually'));
  fireEvent.change(screen.getByLabelText('Receiver connection'), {
    target: { value: `127.0.0.1:53318#${'b'.repeat(64)}#unexpected` },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Connect device' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Paste the receiver’s connection text');
  expect(fetch.mock.calls).toHaveLength(1);
});

it('backs off idle polling and refreshes active offers and transfers every second', async () => {
  vi.useFakeTimers();
  const job = {
    id: 'offer1',
    name: 'capture.pcap',
    peer: 'Laptop',
    size: 100,
    bytes: 0,
    direction: 'receive',
    state: 'pending',
    started: new Date().toISOString(),
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => running })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...running, jobs: [job] }) })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ...running, jobs: [{ ...job, state: 'receiving' }] }),
    })
    .mockResolvedValue({
      ok: true,
      json: async () => ({ ...running, jobs: [{ ...job, state: 'completed' }] }),
    });
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await act(async () => {});
  await act(async () => vi.advanceTimersByTimeAsync(3999));
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByRole('button', { name: 'Accept file' })).toBeVisible();
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('button', { name: 'Cancel capture.pcap' })).toBeVisible();
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).toHaveBeenCalledTimes(4);
  await act(async () => vi.advanceTimersByTimeAsync(3999));
  expect(fetch).toHaveBeenCalledTimes(4);
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(fetch).toHaveBeenCalledTimes(5);
});

it('stays Offline after Stop aborts an in-flight poll and ignores its late snapshot', async () => {
  vi.useFakeTimers();
  let pollSignal: AbortSignal | undefined;
  let resolvePoll!: (response: object) => void;
  let snapshots = 0;
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/stop')) return { ok: true, json: async () => stopped };
    if (++snapshots === 1) return { ok: true, json: async () => running };
    pollSignal = init.signal as AbortSignal;
    return new Promise((resolve) => {
      resolvePoll = resolve;
    });
  });
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await act(async () => {});
  await act(async () => vi.advanceTimersByTimeAsync(4000));
  expect(snapshots).toBe(2);
  fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
  await act(async () => {});
  expect(pollSignal?.aborted).toBe(true);
  expect(screen.getByText('Offline')).toBeVisible();
  expect(screen.queryByText('Checking…')).not.toBeInTheDocument();
  await act(async () => resolvePoll({ ok: true, json: async () => running }));
  expect(screen.getByLabelText('Receive folder')).toHaveValue('/downloads');
  expect(screen.getByRole('button', { name: 'Enable local transfer' })).toBeEnabled();
  expect(screen.getByText('Offline')).toBeVisible();
  await act(async () => vi.advanceTimersByTimeAsync(12000));
  expect(snapshots).toBe(2);
});

it('ignores a delayed send-cleanup snapshot that arrives after Stop sharing', async () => {
  vi.useFakeTimers();
  let resolveCleanup!: (response: object) => void;
  let cleanupSignal: AbortSignal | null | undefined;
  let snapshots = 0;
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/stop')) return { ok: true, json: async () => stopped };
    if (url.includes('/send?')) return Response.json({ sent: true });
    if (++snapshots === 1) return { ok: true, json: async () => running };
    cleanupSignal = init.signal;
    return new Promise((resolve) => {
      resolveCleanup = resolve;
    });
  });
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /Laptop 192/ }));
  fireEvent.change(screen.getByLabelText(/Select files to send/), {
    target: { files: [new File(['owned fixture'], 'capture.txt')] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send 1 file' }));
  await act(async () => {});
  expect(screen.getByText('Files received and checksums matched.')).toBeVisible();
  expect(snapshots).toBe(2);
  expect(cleanupSignal).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
  await act(async () => {});
  expect(screen.getByText('Offline')).toBeVisible();
  await act(async () => resolveCleanup({ ok: true, json: async () => running }));
  expect(screen.getByText('Offline')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Stop sharing' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Device name')).toHaveValue('Workstation');
  expect(screen.getByRole('button', { name: 'Enable local transfer' })).toBeEnabled();
  await act(async () => vi.advanceTimersByTimeAsync(12000));
  expect(snapshots).toBe(2);
});

it('uses the data-phase rate and ETA from the host regardless of approval time', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      ...running,
      jobs: [
        {
          id: 'active1',
          name: 'capture.pcap',
          peer: 'Laptop',
          size: 2048,
          bytes: 512,
          bytesPerSecond: 256,
          etaSeconds: 6,
          direction: 'receive',
          state: 'receiving',
          started: new Date(Date.now() - 3000).toISOString(),
        },
      ],
    }),
  }));
  vi.stubGlobal('fetch', fetch);
  render(<LocalTransfer />);
  await act(async () => {});
  expect(screen.getByText('512 B / 2.0 KiB · 256 B/s · 6s left')).toBeVisible();
});

it('wakes for an incoming offer between observations and stops the watch on exit', async () => {
  vi.useFakeTimers();
  const waiting = { ...running, revision: 7 };
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/snapshot')) return Response.json(waiting);
    if (JSON.parse(String(init.body)).after === 7)
      return Response.json({
        ...waiting,
        revision: 8,
        jobs: [{ id: 'offered', state: 'pending', name: 'from-peer', size: 34, peer: 'Notebook' }],
      });
    return new Promise<Response>(() => {});
  });
  vi.stubGlobal('fetch', fetcher);
  const view = render(<LocalTransfer />);
  await act(async () => {});
  await act(async () => vi.advanceTimersByTimeAsync(100));
  expect(screen.getByRole('region', { name: 'Incoming file' })).toHaveTextContent('from-peer');
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(fetcher).toHaveBeenCalledTimes(3);
  const [path, watch] = fetcher.mock.calls[2];
  expect(path).toMatch(/local-share\/watch$/);
  expect(JSON.parse(String(watch.body))).toEqual({ after: 8 });
  view.unmount();
  expect(watch.signal?.aborted).toBe(true);
});
