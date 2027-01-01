import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { HTTPResponse } from '@/shared/types';

import { HTTPResponsePanel } from './HTTPResponsePanel';

const response: HTTPResponse = {
  status: '200 OK',
  statusCode: 200,
  proto: 'HTTP/1.1',
  headers: [{ name: 'content-type', value: 'text/plain' }],
  body: 'hello',
  bodyEncoding: 'text',
  bytes: 5,
  truncated: false,
  redirects: [],
  remoteIp: '127.0.0.1:8080',
  tls: null,
  timings: { dnsMs: 0, connectMs: 1, tlsMs: 0, ttfbMs: 2, totalMs: 3 },
};

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

it('offers a graph only for complete, textual JSON candidates, independent of content type', () => {
  const body = '{"nested":[1,2]}';
  const panel = render(
    <HTTPResponsePanel response={{ ...response, body }} loading={false} error={null} />
  );
  expect(screen.getByRole('button', { name: 'Graph' })).toBeEnabled();
  for (const item of [
    { ...response, body, truncated: true },
    { ...response, body, bodyEncoding: 'base64' as const },
    response,
  ]) {
    panel.rerender(<HTTPResponsePanel response={item} loading={false} error={null} />);
    expect(screen.queryByRole('button', { name: 'Graph' })).toBeNull();
  }
});

describe('HTTPResponsePanel', () => {
  it('searches literal text in either representation without changing JSON tokens or raw copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const body = '{"a":9007199254740993,"a":"[X] [x]","b":1.40e-3}';
    render(<HTTPResponsePanel response={{ ...response, body }} loading={false} error={null} />);
    const search = screen.getByLabelText('Find in response body');
    const content = screen.getByRole('region', { name: 'HTTP response content' });
    expect(content).toHaveTextContent('"a": 9007199254740993, "a": "[X] [x]", "b": 1.40e-3');
    fireEvent.change(search, { target: { value: '[x]' } });
    expect(content.querySelector('mark')).toHaveTextContent('[X]');
    fireEvent.keyDown(search, { key: 'Enter', shiftKey: true });
    expect(content.querySelector('mark')).toHaveTextContent('[x]');
    fireEvent.click(screen.getByRole('button', { name: 'Pretty JSON' }));
    expect(content.querySelector('pre')?.textContent).toBe(body);
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(content.querySelector('mark')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy response body' }));
    await screen.findByText('Response body copied.');
    expect(writeText).toHaveBeenCalledWith(body);
  });

  it('filters duplicate headers in order and keeps the evidence tab for a repeat request', () => {
    const headers = [
      ...response.headers,
      { name: 'Link', value: 'first' },
      { name: 'Link', value: 'second' },
    ];
    const { rerender } = render(
      <HTTPResponsePanel response={{ ...response, headers }} loading={false} error={null} />
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Headers' }));
    fireEvent.change(screen.getByLabelText('Filter response headers'), {
      target: { value: 'link' },
    });
    expect(screen.queryByText('content-type')).toBeNull();
    expect(screen.getAllByRole('definition').map((row) => row.textContent)).toEqual([
      'first',
      'second',
    ]);
    rerender(<HTTPResponsePanel response={null} loading error={null} />);
    rerender(<HTTPResponsePanel response={response} loading={false} error={null} />);
    expect(screen.getByRole('tab', { name: 'Headers' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('content-type')).toBeVisible();
  });

  it('keeps response content named and keyboard focusable before and after evidence arrives', () => {
    const { rerender } = render(<HTTPResponsePanel response={null} loading={false} error={null} />);
    const content = screen.getByRole('region', { name: 'HTTP response content' });
    expect(content).toHaveAttribute('tabindex', '0');
    content.focus();
    expect(content).toHaveFocus();
    expect(content).toHaveTextContent('Send a request');

    rerender(<HTTPResponsePanel response={response} loading={false} error={null} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Headers' }));
    expect(content).toContainElement(screen.getByRole('tabpanel', { name: 'Headers' }));
    content.focus();
    expect(content).toHaveFocus();
  });

  it('formats JSON while preserving the raw response when toggled', () => {
    render(
      <HTTPResponsePanel
        response={{ ...response, body: '{"ok":true}' }}
        loading={false}
        error={null}
      />
    );
    expect(screen.getByText(/"ok": true/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Pretty JSON' }));
    expect(screen.getByText('{"ok":true}')).toBeVisible();
  });
  it('reports clipboard rejection instead of claiming response evidence was copied', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
    });
    render(<HTTPResponsePanel response={response} loading={false} error={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy response body' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/could not copy response body/i)
    );
    expect(screen.queryByText(/^Copied$/)).not.toBeInTheDocument();
  });

  it('does not attribute a deferred copy to newer response evidence', async () => {
    let resolveCopy: (() => void) | undefined;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveCopy = resolve;
        })
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const { rerender } = render(
      <HTTPResponsePanel response={response} loading={false} error={null} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy response body' }));

    rerender(
      <HTTPResponsePanel
        response={{ ...response, status: '201 Created', statusCode: 201, body: 'new evidence' }}
        loading={false}
        error={null}
      />
    );
    resolveCopy?.();

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('hello'));
    expect(screen.getByRole('button', { name: 'Copy response body' })).toHaveTextContent('Copy');
    expect(screen.queryByText('Response body copied.')).not.toBeInTheDocument();
  });

  it('does not reread large immutable response evidence on unrelated parent commits', () => {
    let bodyReads = 0;
    const observed = { ...response };
    Object.defineProperty(observed, 'body', {
      configurable: true,
      enumerable: true,
      get: () => {
        bodyReads += 1;
        return response.body;
      },
    });
    const { rerender } = render(
      <HTTPResponsePanel response={observed} loading={false} error={null} />
    );
    const readsAfterInitialRender = bodyReads;

    rerender(<HTTPResponsePanel response={observed} loading={false} error={null} />);

    expect(readsAfterInitialRender).toBeGreaterThan(0);
    expect(bodyReads).toBe(readsAfterInitialRender);
  });
});
