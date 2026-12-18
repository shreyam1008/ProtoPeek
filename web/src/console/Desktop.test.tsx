import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Desktop } from './Desktop';

afterEach(() => vi.unstubAllGlobals());

it('waits for the user, pins the selected instance and cancels the active watch when leaving', async () => {
  const app = { pid: 32, instance: '87001', parent: 3, name: 'Browser' };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ apps: [app] }))
    .mockImplementationOnce(() => new Promise(() => {}));
  vi.stubGlobal('fetch', fetch);
  render(<Desktop />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Show apps' }));
  fireEvent.click(await screen.findByRole('button', { name: /Browser/ }));
  const req = fetch.mock.calls[1][1] as RequestInit;
  expect(JSON.parse(String(req.body))).toMatchObject({
    pid: 32,
    instance: '87001',
    children: true,
    acknowledgeLocalInspection: true,
  });
  expect(req.signal?.aborted).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Website' }));
  expect(req.signal?.aborted).toBe(true);
  expect(screen.queryByText('Browser')).not.toBeInTheDocument();
});

it('removes raw HAR data before calling the workbench and distinguishes missing and zero body sizes', async () => {
  const fetch = vi
    .fn()
    .mockImplementation((_url, req) => Response.json({ ...JSON.parse(req.body), origins: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<Desktop />);
  fireEvent.click(screen.getByRole('button', { name: 'Website' }));
  const text = JSON.stringify({
    log: {
      entries: [
        {
          request: {
            url: 'https://private:private@example.org/private?q=private',
            method: 'POST',
            bodySize: -1,
            postData: { text: 'private' },
          },
          response: { status: 503, bodySize: 0, content: { text: 'private' } },
        },
      ],
    },
  });
  fireEvent.change(screen.getByLabelText('Request file'), {
    target: { files: [{ size: text.length, text: async () => text }] },
  });
  expect(await screen.findByText('https://example.org')).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    entries: [{ origin: 'https://example.org', method: 'POST', status: 503, received: 0 }],
    skipped: 0,
  });
  expect(screen.getByText('Known out').nextElementSibling).toHaveTextContent('—');
  expect(screen.getByText('Known in').nextElementSibling).toHaveTextContent('0 B');
});
