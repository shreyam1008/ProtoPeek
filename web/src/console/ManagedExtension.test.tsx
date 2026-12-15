import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ManagedExtension } from './ManagedExtension';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const available = {
  id: 'cloudflared',
  status: 'available',
  version: '2026.10.7',
  installBytes: 55390512,
  canInstall: true,
  canRemove: false,
  message: 'Available on this host.',
  sourceUrl:
    'https://github.com/cloudflare/cloudflared/releases/download/2026.10.7/cloudflared-linux-amd64',
};

describe('managed companion', () => {
  it('shows size and source before Get and sends only the allowlisted id', async () => {
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('_protopeek_csrf_token=test-token');
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json(available))
      .mockResolvedValueOnce(
        Response.json({
          ...available,
          status: 'installed',
          canInstall: false,
          canRemove: true,
          installBytes: 0,
        })
      );
    vi.stubGlobal('fetch', fetch);
    render(<ManagedExtension id="cloudflared" />);
    await screen.findByRole('button', { name: 'Get cloudflared' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/52.8 MiB/)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', available.sourceUrl);
    fireEvent.click(screen.getByRole('button', { name: 'Get cloudflared' }));
    await screen.findByRole('button', { name: 'Remove cloudflared' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: '{"id":"cloudflared"}',
      headers: { 'Content-Type': 'application/json', 'x-protopeek-csrf-token': 'test-token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remove cloudflared' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('rejects malformed status and never offers to remove an external tool', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ...available, status: 'external', canRemove: true }))
      .mockResolvedValueOnce(Response.json({ ...available, status: 'external', canRemove: false }));
    vi.stubGlobal('fetch', fetch);
    render(<ManagedExtension id="cloudflared" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not read companion status.');
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check companion status' }));
    await screen.findByText('On PATH');
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
  });
  it('distinguishes a lightweight aria2 download from preparing a local companion', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          ...available,
          id: 'aria2',
          version: '1.37.0',
          installBytes: 2480000,
          sourceUrl: 'https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2.zip',
        })
      )
      .mockResolvedValueOnce(
        Response.json({ ...available, id: 'aria2', installBytes: 0, sourceUrl: undefined })
      );
    vi.stubGlobal('fetch', fetch);
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <ManagedExtension id="aria2" /> }),
      history: createMemoryHistory(),
    });
    render(<RouterProvider router={router} />);
    await screen.findByRole('button', { name: 'Get aria2' });
    expect(screen.getByText(/Download 2.4 MiB/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Prepare aria2' });
    expect(screen.getByText(/no download is needed/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Use built-in HTTP only' })).toHaveAttribute(
      'href',
      '/settings?section=downloads'
    );
  });
  it('offers explicit repair only for the recoverable managed aria2 archive', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(
      Response.json({
        ...available,
        id: 'aria2',
        status: 'invalid',
        sourceUrl: 'https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2.zip',
      })
    );
    vi.stubGlobal('fetch', fetch);
    render(<ManagedExtension id="aria2" />);
    expect(await screen.findByRole('button', { name: 'Repair aria2' })).toBeEnabled();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
  });
  it('can repair a verified partial Windows cache without a download', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(
      Response.json({
        ...available,
        id: 'aria2',
        status: 'incomplete',
        installBytes: 0,
        canRemove: true,
        sourceUrl: undefined,
      })
    );
    vi.stubGlobal('fetch', fetch);
    render(<ManagedExtension id="aria2" />);
    expect(await screen.findByRole('button', { name: 'Repair aria2' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remove aria2 cache' })).toBeEnabled();
    expect(screen.getByText(/no download is needed/i)).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('ignores a result arriving after cancellation', async () => {
    let resolve: (response: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((done) => {
            resolve = done;
          })
      )
    );
    render(<ManagedExtension id="cloudflared" />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop waiting' }));
    resolve(Response.json(available));
    await waitFor(() => expect(screen.getByText(/Stopped waiting/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Get cloudflared' })).not.toBeInTheDocument();
  });
});
