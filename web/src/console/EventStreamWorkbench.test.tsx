import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearOperationReceipts,
  readOperationReceipts,
  readRunningRequests,
} from './app/operation-receipts';
import { EventStreamWorkbench } from './EventStreamWorkbench';
import { connectEventStream, type StreamEvent, sendStreamMessage } from './event-stream-api';

vi.mock('./event-stream-api', async (original) => ({
  ...(await original<typeof import('./event-stream-api')>()),
  connectEventStream: vi.fn(),
  sendStreamMessage: vi.fn(),
}));
afterEach(async () => {
  cleanup();
  await waitFor(() => expect(readRunningRequests()).toMatchObject({ websocket: 0, sse: 0 }));
  clearOperationReceipts();
  Reflect.deleteProperty(navigator, 'clipboard');
  vi.resetAllMocks();
});

function liveConnection() {
  vi.mocked(connectEventStream).mockImplementation(async (_request, signal, emit) => {
    emit({ kind: 'open', sessionId: 'test-session', elapsedMs: 0, status: 101 });
    emit({ kind: 'message', data: 'hello', elapsedMs: 2, encoding: 'text' });
    await new Promise<void>((resolve) =>
      signal.addEventListener('abort', () => resolve(), { once: true })
    );
  });
}

describe('event stream workbench', () => {
  it('does no traffic on mount, sends only on request, and disconnects cleanly', async () => {
    liveConnection();
    render(<EventStreamWorkbench />);
    expect(connectEventStream).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText('hello')).toBeVisible();
    expect(readRunningRequests().websocket).toBe(1);
    expect(readOperationReceipts()).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Message', { exact: true }), {
      target: { value: '{"ping":true}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() =>
      expect(sendStreamMessage).toHaveBeenCalledWith(
        'test-session',
        '{"ping":true}',
        'text',
        expect.any(AbortSignal)
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByRole('button', { name: 'Connect' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Disconnected by you');
    expect(connectEventStream).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(readOperationReceipts()).toMatchObject([
      { operation: 'websocket', outcome: 'cancelled', count: 1 },
    ]);
    expect(JSON.stringify(readOperationReceipts())).not.toMatch(
      /test-session|hello|ping|localhost/
    );
  });
  it('closes upstream when unmounted and allows inspecting and clearing received events', async () => {
    liveConnection();
    const view = render(<EventStreamWorkbench />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect event 2' }));
    expect(
      within(screen.getByRole('complementary', { name: 'Selected event' })).getByText('hello')
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Clear events' }));
    expect(screen.queryByText('hello')).not.toBeInTheDocument();
    const signal = vi.mocked(connectEventStream).mock.calls[0][1];
    view.unmount();
    expect(signal.aborted).toBe(true);
    await waitFor(() =>
      expect(readOperationReceipts()).toMatchObject([
        { operation: 'websocket', outcome: 'cancelled', count: 1 },
      ])
    );
  });
  it('shows failures, supports retry, and hides sends for SSE', async () => {
    vi.mocked(connectEventStream).mockRejectedValueOnce(new Error('Connection refused'));
    render(<EventStreamWorkbench />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection refused');
    expect(readOperationReceipts()).toMatchObject([
      { operation: 'websocket', outcome: 'failed', count: 0 },
    ]);
    fireEvent.change(screen.getByLabelText('Protocol'), { target: { value: 'sse' } });
    expect(screen.getByLabelText('Endpoint URL')).toHaveValue('http://localhost:8080/');
    expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument();
    vi.mocked(connectEventStream).mockResolvedValueOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(connectEventStream).toHaveBeenCalledTimes(2));
  });
  it('loads a binary event into the live composer reversibly and only sends on an explicit shortcut', async () => {
    vi.mocked(connectEventStream).mockImplementation(async (_, signal, emit) => {
      emit({ kind: 'open', sessionId: 'test-session', elapsedMs: 0 });
      emit({ kind: 'message', encoding: 'base64', data: 'aGk=', elapsedMs: 2 });
      await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
    });
    render(<EventStreamWorkbench />);
    const editor = screen.getByLabelText('Message', { exact: true });
    fireEvent.change(editor, { target: { value: 'unsent' } });
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true });
    expect(connectEventStream).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText('Endpoint URL'), { key: 'Enter', metaKey: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect event 2' }));
    const load = screen.getByRole('button', { name: 'Load into message' });
    fireEvent.click(load);
    expect(editor).toHaveFocus();
    expect(editor).toHaveValue('aGk=');
    expect(screen.getByLabelText('Message format')).toHaveValue('base64');
    fireEvent.click(screen.getByRole('button', { name: 'Restore message' }));
    expect(editor).toHaveValue('unsent');
    expect(screen.getByLabelText('Message format')).toHaveValue('text');
    fireEvent.click(load);
    for (const options of [
      {},
      { ctrlKey: true, repeat: true },
      { metaKey: true, isComposing: true },
      { ctrlKey: true, shiftKey: true },
    ])
      fireEvent.keyDown(editor, { key: 'Enter', ...options });
    expect(sendStreamMessage).not.toHaveBeenCalled();
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true });
    await waitFor(() =>
      expect(sendStreamMessage).toHaveBeenCalledWith(
        'test-session',
        'aGk=',
        'base64',
        expect.any(AbortSignal)
      )
    );
    expect(connectEventStream).toHaveBeenCalledOnce();
    expect(localStorage.length).toBe(0);
  });
  it('rejects invalid base64 and oversized UTF-8 without losing the message or sending', async () => {
    liveConnection();
    render(<EventStreamWorkbench />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    const send = screen.getByRole('button', { name: 'Send message' });
    await waitFor(() => expect(send).toBeEnabled());
    const editor = screen.getByLabelText<HTMLTextAreaElement>('Message', { exact: true });
    const form = editor.form;
    if (!form) throw new Error('Message composer missing');
    form.scrollIntoView = vi.fn();
    fireEvent.change(editor, { target: { value: 'é'.repeat(32769) } });
    fireEvent.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('64 KiB');
    expect(editor).toBeInvalid();
    expect(editor).toHaveAccessibleDescription(/64 KiB/);
    // An alert can be queryable before its post-render scroll effect has run.
    await waitFor(() => expect(form.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }));
    fireEvent.change(screen.getByLabelText('Message format'), { target: { value: 'base64' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(editor).toBeValid();
    fireEvent.change(editor, { target: { value: 'aGk' } });
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true });
    expect(await within(form).findByRole('alert')).toHaveTextContent('base64');
    expect(editor).toHaveAccessibleDescription(/base64/);
    await waitFor(() => expect(form.scrollIntoView).toHaveBeenCalledTimes(2));
    expect(editor).toHaveValue('aGk');
    fireEvent.change(editor, { target: { value: 'aGk=' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(editor).not.toHaveAttribute('aria-describedby');
    expect(sendStreamMessage).not.toHaveBeenCalled();
  });
  it('keeps send failures separate from message validation and allows an explicit retry', async () => {
    liveConnection();
    vi.mocked(sendStreamMessage).mockRejectedValueOnce(new Error('Write failed'));
    render(<EventStreamWorkbench />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await screen.findByText('hello');
    const editor = screen.getByLabelText('Message', { exact: true });
    fireEvent.change(editor, { target: { value: 'retry me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Write failed');
    expect(editor).toBeValid();
    expect(editor).toHaveValue('retry me');
    expect(screen.getByRole('status')).toHaveTextContent('Connected');
    expect(sendStreamMessage).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByText('retry me', { selector: 'button' });
    expect(sendStreamMessage).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('keeps an empty message inspectable and ignores a late send after reconnecting', async () => {
    let finish!: () => void;
    vi.mocked(sendStreamMessage).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    liveConnection();
    render(<EventStreamWorkbench />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect event 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() =>
      expect(sendStreamMessage).toHaveBeenCalledWith(
        'test-session',
        '',
        'text',
        expect.any(AbortSignal)
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await screen.findByRole('button', { name: 'Connect' });
    expect(vi.mocked(sendStreamMessage).mock.calls[0][3].aborted).toBe(true);
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'ws://next.test/' },
    });
    expect(screen.getByText('Events from previous endpoint')).toBeVisible();
    vi.mocked(connectEventStream).mockImplementationOnce(async (_, _signal, emit) => {
      emit({ kind: 'open', elapsedMs: 1 });
      emit({ kind: 'message', elapsedMs: 2, encoding: 'text' });
      emit({ kind: 'closed', status: 1011, elapsedMs: 3, detail: 'Connection closed' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await screen.findByText('Connection closed · 1011');
    await act(async () => finish());
    expect(screen.queryByLabelText('Selected event')).toBeNull();
    expect(screen.queryByText('hello')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Inspect event/ })).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect event 4' }));
    expect(screen.getByLabelText('Selected event')).toHaveTextContent('(empty message)');
    expect(readOperationReceipts()).toMatchObject([
      { operation: 'websocket', outcome: 'partial', count: 1 },
      { operation: 'websocket', outcome: 'cancelled', count: 1 },
    ]);
  });

  it.each([
    ['Server ended the event stream', 'success'],
    ['Session duration reached', 'partial'],
    ['Request cancelled', 'cancelled'],
    ['Read failed', 'failed'],
  ])('reports SSE closure: %s without storing the target or reconnecting', async (detail, outcome) => {
    vi.mocked(connectEventStream).mockImplementationOnce(async (_, _signal, emit) => {
      emit({ kind: 'open', elapsedMs: 0, status: 200 });
      emit({ kind: 'closed', elapsedMs: 1, detail });
    });
    render(<EventStreamWorkbench />);
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'https://fixture.test/events' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() =>
      expect(readOperationReceipts()).toMatchObject([{ operation: 'sse', outcome, count: 0 }])
    );
    expect(readOperationReceipts()[0]).not.toHaveProperty('target');
    expect(connectEventStream).toHaveBeenCalledOnce();
  });
  it('filters and navigates SSE by event ID, pins a detail past eviction and reports total received on limit', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    let push!: (event: StreamEvent) => void;
    let close!: () => void;
    vi.mocked(connectEventStream).mockImplementation(async (_, _signal, emit) => {
      push = emit;
      emit({ kind: 'open', elapsedMs: 0, status: 200 });
      for (const id of ['cursor-A', 'cursor-B'])
        emit({ kind: 'message', event: 'change', id, data: 'a\nb', elapsedMs: 3 });
      await new Promise<void>((resolve) => {
        close = resolve;
      });
    });
    render(<EventStreamWorkbench />);
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'https://fixture.test/feed?token=secret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    const search = await screen.findByLabelText('Filter events');
    fireEvent.change(search, { target: { value: 'CURSOR' } });
    expect(screen.queryByRole('button', { name: 'Inspect event 1' })).toBeNull();
    const first = screen.getByRole('button', { name: 'Inspect event 2' });
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: 'Inspect event 3' })).toHaveFocus();
    expect(screen.getByText('Last event ID: cursor-B')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Load into message' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy event ID' }));
    await screen.findByText('Event ID copied.');
    expect(writeText).toHaveBeenCalledWith('cursor-B');
    await act(async () => {
      for (let i = 0; i < 200; i++) push({ kind: 'message', elapsedMs: 4, data: String(i) });
      push({ kind: 'closed', elapsedMs: 5, detail: 'stopped at the 2 MiB stream limit' });
      close();
    });
    expect(screen.getByText('No retained events match.')).toBeVisible();
    expect(screen.getByText('Selected event rolled off timeline')).toBeVisible();
    expect(screen.getByText('Last event ID: cursor-B')).toBeVisible();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close detail' }), { key: 'Escape' });
    expect(search).toHaveFocus();
    expect(screen.queryByLabelText('Selected event')).toBeNull();
    expect(connectEventStream).toHaveBeenCalledOnce();
    expect(readOperationReceipts()).toMatchObject([
      { operation: 'sse', outcome: 'partial', count: 202 },
    ]);
    expect(JSON.stringify(readOperationReceipts())).not.toMatch(/cursor|secret|fixture/);
  });
  it('records no connection on invalid input, one success on normal close, and a partial after missing close', async () => {
    render(<EventStreamWorkbench />);
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'ws://user:pw@fixture.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('embedded credentials');
    expect(readOperationReceipts()).toHaveLength(0);
    expect(connectEventStream).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'ws://fixture.test' },
    });
    vi.mocked(connectEventStream)
      .mockImplementationOnce(async (_, _signal, emit) => {
        emit({ kind: 'open', elapsedMs: 0 });
        emit({ kind: 'closed', elapsedMs: 3, status: 1000 });
      })
      .mockImplementationOnce(async (_, _signal, emit) => {
        emit({ kind: 'open', elapsedMs: 0 });
        emit({ kind: 'message', elapsedMs: 3, data: 'never stored' });
      });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() =>
      expect(readOperationReceipts()).toMatchObject([
        { operation: 'websocket', outcome: 'success', count: 0 },
      ])
    );
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() =>
      expect(readOperationReceipts()[0]).toMatchObject({
        operation: 'websocket',
        outcome: 'partial',
        count: 1,
      })
    );
    expect(readOperationReceipts()).toHaveLength(2);
  });
});
