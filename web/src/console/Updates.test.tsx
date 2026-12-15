import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type UpdateState, Updates } from './Updates';

const initial: UpdateState = {
  installation: {
    version: 'v0.6.1',
    revision: 'a'.repeat(40),
    channel: 'stable',
    os: 'windows',
    arch: 'amd64',
    executable: 'C:/Programs/ProtoPeek/protopeek.exe',
    manager: 'direct',
    canUpdate: true,
    reason: '',
    commands: [],
  },
  plan: null,
  phase: 'idle',
  error: '',
  restartRequired: false,
  notice: '',
};
const checked: UpdateState = {
  ...initial,
  phase: 'checked',
  plan: {
    id: 'reviewed-release',
    version: 'v0.7.0',
    revision: '',
    channel: 'stable',
    url: 'https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.7.0',
    available: true,
    checkedAt: '2026-09-08T00:00:00Z',
    archive: 'release.zip',
    size: 30 * 1048576,
  },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('Updates', () => {
  it('lets the user check first and install the reviewed release; explains server restart', async () => {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url);
        calls.push({ url: path, body: init?.body ? JSON.parse(String(init.body)) : null });
        return Response.json(
          path.endsWith('/check')
            ? checked
            : path.endsWith('/apply')
              ? { ...checked, phase: 'installed', restartRequired: true }
              : initial
        );
      })
    );
    render(<Updates />);
    await screen.findByText('ProtoPeek v0.6.1');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain('/state');
    expect(screen.queryByRole('button', { name: /Install ProtoPeek/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    await screen.findByText('Update available: v0.7.0');
    const install = screen.getByRole('button', { name: 'Install ProtoPeek v0.7.0' });
    expect(calls).toHaveLength(2);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(install);
    await screen.findByText('Update installed · restart required');
    expect(screen.getByText(/Reloading this browser tab alone/)).toBeInTheDocument();
    expect(calls.find((c) => c.url.endsWith('/apply'))?.body).toEqual({
      id: 'reviewed-release',
      confirm: true,
    });
    expect(screen.queryByRole('button', { name: /Install ProtoPeek/ })).not.toBeInTheDocument();
  });
  it('checks and installs the current channel in one click and keeps the request across navigation', async () => {
    let finish!: (value: Response) => void;
    const posts: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        if (!init.body) return Response.json(initial);
        posts.push(JSON.parse(String(init.body)));
        if (url.endsWith('/check')) return Response.json(checked);
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      })
    );
    const view = render(<Updates />);
    fireEvent.click(await screen.findByRole('button', { name: 'Update now' }));
    await waitFor(() => expect(posts).toHaveLength(2));
    view.unmount();
    render(<Updates />);
    finish(Response.json({ ...checked, restartRequired: true, phase: 'installed' }));
    await screen.findByText('Update installed · restart required');
    expect(posts).toEqual([{ channel: 'stable' }, { id: 'reviewed-release', confirm: true }]);
  });
  it('keeps the selected preview and cancellation control when returning mid-check', async () => {
    let finish!: (value: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/state')
          ? Response.json(initial)
          : new Promise<Response>((resolve) => {
              finish = resolve;
            })
      )
    );
    const view = render(<Updates />);
    fireEvent.change(await screen.findByLabelText('Release channel'), {
      target: { value: 'nightly' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    view.unmount();
    render(<Updates />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    finish(
      Response.json({
        ...checked,
        plan: { ...checked.plan, version: 'v0.0.0-nightly', channel: 'nightly' },
      })
    );
    await screen.findByRole('button', { name: 'Install ProtoPeek v0.0.0-nightly' });
    expect(screen.getByLabelText('Release channel')).toHaveValue('nightly');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([
    ['current', 'You’re up to date'],
    ['managed', 'Update available: v0.7.0'],
    ['mismatch', 'Release channel changed. Check for updates again.'],
    ['restart', 'Update installed · restart required'],
  ])('never applies an ineligible result: %s', async (mode, message) => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = url.slice(url.lastIndexOf('/') + 1);
        calls.push(path);
        if (path === 'state') return Response.json(initial);
        return Response.json({
          ...checked,
          installation: { ...initial.installation, canUpdate: mode !== 'managed' },
          restartRequired: mode === 'restart',
          plan: {
            ...checked.plan,
            channel: mode === 'mismatch' ? 'nightly' : 'stable',
            available: mode !== 'current',
          },
        });
      })
    );
    render(<Updates />);
    fireEvent.click(await screen.findByRole('button', { name: 'Update now' }));
    await screen.findByText(message);
    expect(calls).not.toContain('apply');
  });
  it('shows local notes offline and renders checked notes as text only', async () => {
    const fetch = vi.fn(async (url: string) =>
      Response.json(
        url.endsWith('/state')
          ? { ...initial, installation: { ...initial.installation, notes: '- Offline changes' } }
          : {
              ...checked,
              plan: {
                ...checked.plan,
                notes: '- <img src="https://private.invalid/">\n- Improved downloads',
              },
            }
      )
    );
    vi.stubGlobal('fetch', fetch);
    render(<Updates />);
    await screen.findByText('Offline changes');
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    await screen.findByText('Improved downloads');
    expect(screen.getByText(/<img src=/)).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([
    'nightly',
    'edge',
  ])('invalidates a preview when switching to %s and warns', async (channel) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        Response.json(String(url).endsWith('/state') ? initial : checked)
      )
    );
    render(<Updates />);
    await screen.findByText('ProtoPeek v0.6.1');
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    await screen.findByText('Update available: v0.7.0');
    fireEvent.change(screen.getByLabelText('Release channel'), { target: { value: channel } });
    expect(
      screen.getByText(
        channel === 'nightly'
          ? /Nightly is a manually refreshed preview/
          : /Edge is a legacy prerelease/
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Install ProtoPeek/ })).not.toBeInTheDocument();
    expect(screen.getByText(`pp update --channel ${channel}`)).toBeInTheDocument();
  });
  it('shows package-manager instructions without offering direct replacement', async () => {
    const managed = {
      ...checked,
      installation: {
        ...initial.installation,
        manager: 'Scoop',
        canUpdate: false,
        reason: 'Managed by Scoop.',
        commands: ['scoop update protopeek'],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(managed))
    );
    render(<Updates />);
    await screen.findByText('scoop update protopeek');
    expect(screen.getByText('Managed by Scoop.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update now' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Install ProtoPeek/ })).not.toBeInTheDocument();
  });
  it('cancels the request and recovers the server state', async () => {
    let aborted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (!String(url).endsWith('/check')) return Response.json(initial);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('Cancelled', 'AbortError'));
          });
        });
      })
    );
    render(<Updates />);
    await screen.findByText('ProtoPeek v0.6.1');
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(aborted).toBe(true));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Check for updates' })).toBeEnabled()
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Update check cancelled');
  });
  it('keeps a failed download retryable and does not claim success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/apply')
          ? new Response('Checksum verification failed', { status: 409 })
          : Response.json(checked)
      )
    );
    render(<Updates />);
    await screen.findByText('Update available: v0.7.0');
    fireEvent.click(screen.getByRole('button', { name: 'Install ProtoPeek v0.7.0' }));
    await screen.findByText('Checksum verification failed');
    expect(screen.queryByText('Update installed · restart required')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Install ProtoPeek v0.7.0' })).toBeEnabled();
  });
});
