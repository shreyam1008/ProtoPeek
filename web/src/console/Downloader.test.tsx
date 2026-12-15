import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProtoPeekRouter } from './router';

afterEach(() => vi.unstubAllGlobals());

describe('Download workspace', () => {
  it('shares a source and queue and keeps nearby sharing adjacent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ health: { status: 'stopped' } }))
    );
    render(
      <RouterProvider
        router={createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/downloader'] }))}
      />
    );
    const nav = within(await screen.findByRole('navigation', { name: 'Files workflows' }));
    expect(nav.getAllByRole('link').map((a) => a.textContent?.trim())).toEqual([
      'Downloads',
      'Local transfer',
    ]);
    const queue = await screen.findByRole('region', { name: 'Transfers' });
    const source = screen.getByLabelText(/HTTP\(S\) URLs/);
    fireEvent.change(screen.getByLabelText('Save as'), { target: { value: 'media' } });
    expect(await screen.findByText('Item 1')).toBeVisible();
    expect(queue).toBeVisible();
    expect(source).toBeVisible();
  });
  it('adapts help to save mode changes without changing the route', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ health: { status: 'stopped' } }))
    );
    const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/downloader'] }));
    render(<RouterProvider router={router} />);
    fireEvent.change(await screen.findByLabelText('Save as'), { target: { value: 'media' } });
    await screen.findByText('Item 1');
    fireEvent.click(screen.getByRole('button', { name: 'Open ProtoPeek help' }));
    const help = await screen.findByRole('dialog', { name: 'Help for this tool' });
    expect(within(help).getByRole('heading', { name: 'Media downloader' })).toBeVisible();
    expect(within(help).getByText(/Use Save as/)).toBeVisible();
    expect(router.state.location.pathname).toBe('/downloader');
    fireEvent.click(within(help).getByRole('button', { name: 'Close help' }));
    fireEvent.change(screen.getByLabelText('Save as'), { target: { value: 'auto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open ProtoPeek help' }));
    const filesHelp = await screen.findByRole('dialog', { name: 'Help for this tool' });
    expect(within(filesHelp).getByText(/Paste a link or one file per line/)).toBeVisible();
    expect(router.state.location.pathname).toBe('/downloader');
  });
});
