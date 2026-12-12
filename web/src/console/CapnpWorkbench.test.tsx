import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  clearOperationReceipts,
  readOperationReceipts,
  readRunningRequests,
} from './app/operation-receipts';
import { CapnpWorkbench } from './CapnpWorkbench';
import { callCapnp, readCapnpFiles } from './capnp-api';

afterEach(() => {
  clearOperationReceipts();
  vi.unstubAllGlobals();
});
it('reports a failed compiler check instead of checking forever', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  render(<CapnpWorkbench />);
  await screen.findByText(/Could not check the source compiler/);
  expect(screen.queryByText(/Checking local compiler/)).not.toBeInTheDocument();
});

it('rejects invalid UTF-8 source without silently replacing bytes', async () => {
  const file = {
    name: 'test.capnp',
    size: 2,
    arrayBuffer: async () => new Uint8Array([0xc3, 0x28]).buffer,
  } as File;
  await expect(readCapnpFiles([file])).rejects.toThrow();
});
const method = {
  interfaceId: '0xb1529bf8e102de33',
  interfaceName: 'example.capnp:Workbench',
  ordinal: 1,
  name: 'add',
  paramsId: '0x1',
  resultsId: '0x2',
  fields: [{ name: 'a', type: 'int64', union: false }],
};
const schema = { schemaBase64: 'AAAA', nodeCount: 4, methods: [method] };
const response = {
  address: 'localhost:7000',
  remoteAddress: '127.0.0.1:7000',
  transport: 'tcp',
  durationMs: 3,
  observedAt: '2026-09-06T12:00:00Z',
  result: { sum: '9007199254740993' },
};

it('loads a schema without connecting and preserves exact numeric input on call', async () => {
  const calls: { path: string; body: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, options?: RequestInit) => {
      calls.push({ path: url.pathname, body: String(options?.body ?? '') });
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: true });
      return Response.json(url.pathname.endsWith('schema') ? schema : response);
    })
  );
  render(<CapnpWorkbench />);
  fireEvent.click(screen.getByText('Paste a source schema'));
  fireEvent.change(screen.getByLabelText('Cap’n Proto schema source'), {
    target: { value: '@0xabcdefabcdefabcd; interface Test {}' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compile pasted schema' }));
  await screen.findByRole('button', { name: /example.capnp:Workbench add/ });
  expect(calls.some((call) => call.path.endsWith('/call'))).toBe(false);
  expect(readOperationReceipts()).toHaveLength(0);
  fireEvent.change(screen.getByLabelText('Cap’n Proto request JSON'), {
    target: { value: '{"a":9007199254740993}' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  await waitFor(() =>
    expect(screen.getByLabelText('Cap’n Proto response JSON')).toHaveValue(
      JSON.stringify(response.result, null, 2)
    )
  );
  expect(calls.find((call) => call.path.endsWith('/call'))?.body).toContain(
    '"params":{"a":9007199254740993}'
  );
  expect(readOperationReceipts()).toMatchObject([
    { operation: 'capnp', outcome: 'success', count: 1 },
  ]);
  expect(JSON.stringify(readOperationReceipts())).not.toMatch(/localhost|9007199254740993|schema/);
  fireEvent.change(screen.getByLabelText('Cap’n Proto endpoint'), {
    target: { value: 'other:7000' },
  });
  expect(screen.getByText(/Editor changed/)).toBeVisible();
  expect(screen.getByText(/localhost:7000 → 127.0.0.1:7000/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Cap’n Proto endpoint'), {
    target: { value: 'localhost:7000' },
  });
  expect(screen.queryByText(/Editor changed/)).toBeNull();
});

it('cancels a call and ignores a late result', async () => {
  let finish!: (value: Response) => void;
  let signal: AbortSignal | null | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, options?: RequestInit) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: false });
      if (url.pathname.endsWith('schema')) return Response.json(schema);
      signal = options?.signal;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    })
  );
  render(<CapnpWorkbench />);
  fireEvent.click(screen.getByText('Paste a source schema'));
  fireEvent.change(screen.getByLabelText('Cap’n Proto schema source'), {
    target: { value: 'schema' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compile pasted schema' }));
  await screen.findByRole('button', { name: /example.capnp:Workbench add/ });
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  await screen.findByRole('button', { name: 'Cancel calling' });
  expect(readRunningRequests().capnp).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel calling' }));
  expect(signal?.aborted).toBe(true);
  finish(Response.json(response));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Cancelled'));
  await waitFor(() =>
    expect(readOperationReceipts()).toMatchObject([
      { operation: 'capnp', outcome: 'cancelled', count: 0 },
    ])
  );
  expect(readRunningRequests().capnp).toBe(0);
  expect(screen.queryByLabelText('Cap’n Proto response JSON')).not.toBeInTheDocument();
});

it('rejects malformed JSON before fetch', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  await expect(
    callCapnp(
      {
        schemaBase64: 'AAAA',
        address: 'localhost:7000',
        transport: 'tcp',
        serverName: '',
        rootCaPem: '',
        interfaceId: method.interfaceId,
        ordinal: 1,
        timeoutMs: 1000,
        params: '{bad}',
      },
      new AbortController().signal
    )
  ).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});

async function loadFixture() {
  fireEvent.click(screen.getByText('Paste a source schema'));
  fireEvent.change(screen.getByLabelText('Cap’n Proto schema source'), {
    target: { value: 'schema' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compile pasted schema' }));
  await screen.findByRole('button', { name: /example.capnp:Workbench add/ });
  fireEvent.click(
    screen.getByText(/Capability call plan & type bindings|Generic type bindings & capability plan/)
  );
  await screen.findByLabelText('Cap’n Proto advanced calls');
}

it('passes selected generic method arguments without rounding request integers', async () => {
  let sent = '';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, options?: RequestInit) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: false });
      if (url.pathname.endsWith('schema'))
        return Response.json({ ...schema, methods: [{ ...method, implicitParameters: ['T'] }] });
      sent = String(options?.body);
      return Response.json(response);
    })
  );
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.change(screen.getByLabelText('Selected method method type T'), {
    target: { value: 'List(Int32)' },
  });
  fireEvent.change(screen.getByLabelText('Cap’n Proto request JSON'), {
    target: { value: '{"a":9007199254740993}' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  await screen.findByLabelText('Cap’n Proto response JSON');
  expect(JSON.parse(sent).methodTypes).toEqual(['List(Int32)']);
  expect(sent).toContain('"params":{"a":9007199254740993}');
});

it('starts a plan only after review and cancels it without accepting a late completion', async () => {
  let finish!: (value: Response) => void;
  let signal: AbortSignal | null | undefined;
  const fetchMock = vi.fn(async (url: URL, options?: RequestInit) => {
    if (url.pathname.endsWith('capabilities')) return Response.json({ available: false });
    if (url.pathname.endsWith('schema')) return Response.json(schema);
    signal = options?.signal;
    return new Promise<Response>((resolve) => {
      finish = resolve;
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  fireEvent.click(screen.getByRole('button', { name: 'Review plan' }));
  expect(fetchMock.mock.calls.filter(([url]) => url.pathname.endsWith('/call'))).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Run reviewed plan' }));
  await waitFor(() => expect(signal).toBeDefined());
  fireEvent.click(screen.getByRole('button', { name: 'Cancel running plan' }));
  expect(signal?.aborted).toBe(true);
  finish(
    Response.json({
      ...response,
      plan: {
        sentSteps: 1,
        completed: true,
        steps: [
          {
            step: 0,
            interfaceId: method.interfaceId,
            ordinal: method.ordinal,
            result: response.result,
          },
        ],
      },
    })
  );
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Cancelled'));
  await waitFor(() =>
    expect(readOperationReceipts()).toMatchObject([
      { operation: 'capnp', outcome: 'cancelled', count: 0 },
    ])
  );
  expect(screen.queryByLabelText('Cap’n Proto response JSON')).not.toBeInTheDocument();
});

it('settles a pending peer call once on unmount and discards the late result', async () => {
  let resolveCall!: (value: Response) => void;
  let signal: AbortSignal | undefined | null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, options?: RequestInit) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: true });
      if (url.pathname.endsWith('schema')) return Response.json(schema);
      signal = options?.signal;
      return new Promise<Response>((resolve) => {
        resolveCall = resolve;
      });
    })
  );
  const view = render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  await waitFor(() => expect(readRunningRequests().capnp).toBe(1));
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => resolveCall(Response.json(response)));
  expect(readRunningRequests().capnp).toBe(0);
  expect(readOperationReceipts()).toMatchObject([
    { operation: 'capnp', outcome: 'cancelled', count: 0 },
  ]);
});

it.each([
  true,
  false,
])('records one result for a finished plan and zero on first-step failure (completed: %s)', async (completed) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: true });
      if (url.pathname.endsWith('schema')) return Response.json(schema);
      return Response.json({
        ...response,
        plan: {
          sentSteps: 1,
          completed,
          steps: [
            {
              step: 0,
              interfaceId: method.interfaceId,
              ordinal: method.ordinal,
              ...(completed
                ? { result: response.result }
                : { result: null, error: 'Peer refused' }),
            },
          ],
        },
      });
    })
  );
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  fireEvent.click(screen.getByRole('button', { name: 'Review plan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Run reviewed plan' }));
  await screen.findByLabelText('Cap’n Proto response JSON');
  expect(readOperationReceipts()).toMatchObject([
    { operation: 'capnp', outcome: completed ? 'success' : 'failed', count: completed ? 1 : 0 },
  ]);
  expect(readOperationReceipts()[0]).not.toHaveProperty('target');
});

it('discards a reviewed plan when reloading a schema with the same method IDs', async () => {
  let schemasLoaded = 0;
  const sent: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, options?: RequestInit) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: true });
      if (url.pathname.endsWith('schema')) {
        schemasLoaded++;
        return Response.json({ ...schema, schemaBase64: schemasLoaded === 1 ? 'AAAA' : 'BBBB' });
      }
      sent.push(String(options?.body));
      return Response.json({
        ...response,
        plan: {
          sentSteps: 1,
          completed: true,
          steps: [
            {
              step: 0,
              interfaceId: method.interfaceId,
              ordinal: method.ordinal,
              result: response.result,
            },
          ],
        },
      });
    })
  );
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  fireEvent.click(screen.getByRole('button', { name: 'Review plan' }));
  expect(screen.getByRole('button', { name: 'Run reviewed plan' })).toBeEnabled();
  fireEvent.click(screen.getByText('Paste a source schema'));
  fireEvent.change(screen.getByLabelText('Cap’n Proto schema source'), {
    target: { value: 'replacement schema using the same IDs' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compile pasted schema' }));
  await waitFor(() =>
    expect(screen.queryByLabelText('Cap’n Proto advanced calls')).not.toBeInTheDocument()
  );
  expect(schemasLoaded).toBe(2);
  expect(sent).toEqual([]);
  fireEvent.click(screen.getByText('Capability call plan & type bindings'));
  await screen.findByLabelText('Cap’n Proto advanced calls');
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  expect(screen.queryByRole('button', { name: 'Run reviewed plan' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Review plan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Run reviewed plan' }));
  await screen.findByLabelText('Cap’n Proto response JSON');
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0] ?? '{}').schemaBase64).toBe('BBBB');
});

it('reveals and focuses the mobile response when a call starts, keeps Cancel there, and never steals focus on completion', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true }))
  );
  let finish: (value: Response) => void = () => {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: false });
      if (url.pathname.endsWith('schema')) return Response.json(schema);
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    })
  );
  render(<CapnpWorkbench />);
  await loadFixture();
  const panes = screen.getByRole('tablist', { name: 'Cap’n Proto workspace pane' });
  const responseTab = within(panes).getByRole('tab', { name: 'Response' });
  responseTab.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  await waitFor(() => expect(responseTab).toHaveAttribute('aria-selected', 'true'));
  await waitFor(() => expect(responseTab).toHaveFocus());
  expect(responseTab.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  expect(
    within(screen.getByRole('tabpanel', { name: 'Response' })).getByRole('button', {
      name: 'Cancel active call',
    })
  ).toBeEnabled();
  const requestTab = within(panes).getByRole('tab', { name: 'Request' });
  fireEvent.click(requestTab);
  requestTab.focus();
  await act(async () => finish(Response.json(response)));
  expect(requestTab).toHaveAttribute('aria-selected', 'true');
  expect(requestTab).toHaveFocus();
  expect(screen.getByLabelText('Cap’n Proto response JSON')).toHaveValue(
    JSON.stringify(response.result, null, 2)
  );
  expect(screen.queryByRole('button', { name: 'Cancel active call' })).not.toBeInTheDocument();
});

it('cancels directly from the mobile response and rejects late peer evidence', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true }))
  );
  let finish: (value: Response) => void = () => {};
  let signal: AbortSignal | null | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, options?: RequestInit) => {
      if (url.pathname.endsWith('capabilities')) return Response.json({ available: false });
      if (url.pathname.endsWith('schema')) return Response.json(schema);
      signal = options?.signal;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    })
  );
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel active call' }));
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(Response.json(response)));
  expect(screen.getByRole('status')).toHaveTextContent(
    'Cancelled. A request already delivered to the peer may have taken effect.'
  );
  expect(screen.queryByLabelText('Cap’n Proto response JSON')).not.toBeInTheDocument();
});

it.each([
  ['malformed', '{bad}', /Request JSON is invalid/],
  ['non-object', '[]', /JSON must be an object/],
  ['oversized UTF-8', `{"text":"${'é'.repeat(32768)}"}`, /64 KiB/],
])('keeps %s JSON errors in the mobile request editor without a peer call', async (_name, params, message) => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true }))
  );
  const fetchMock = vi.fn(async (url: URL) =>
    Response.json(url.pathname.endsWith('capabilities') ? { available: false } : schema)
  );
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  const input = screen.getByLabelText('Cap’n Proto request JSON');
  fireEvent.change(input, { target: { value: params } });
  const panes = within(screen.getByRole('tablist', { name: 'Cap’n Proto workspace pane' }));
  const responseTab = panes.getByRole('tab', { name: 'Response' });
  responseTab.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message as RegExp);
  await waitFor(() => expect(input).toHaveFocus());
  expect(input).toHaveValue(params as string);
  expect(panes.getByRole('tab', { name: 'Request' })).toHaveAttribute('aria-selected', 'true');
  expect(responseTab.scrollIntoView).not.toHaveBeenCalled();
  expect(fetchMock.mock.calls.some(([url]) => url.pathname.endsWith('/call'))).toBe(false);
  expect(readOperationReceipts()).toHaveLength(0);
});

it('requires complete generic method bindings locally before revealing mobile Response', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true }))
  );
  const fetchMock = vi.fn(async (url: URL) =>
    Response.json(
      url.pathname.endsWith('capabilities')
        ? { available: false }
        : { ...schema, methods: [{ ...method, implicitParameters: ['T', 'U'] }] }
    )
  );
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.change(screen.getByLabelText('Selected method method type T'), {
    target: { value: 'Text' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Bind every generic method type');
  expect(
    within(screen.getByRole('tablist', { name: 'Cap’n Proto workspace pane' })).getByRole('tab', {
      name: 'Request',
    })
  ).toHaveAttribute('aria-selected', 'true');
  expect(fetchMock.mock.calls.some(([url]) => url.pathname.endsWith('/call'))).toBe(false);
});

it('names a malformed later plan step and preserves the active pane and review-button focus', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true }))
  );
  const fetchMock = vi.fn(async (url: URL) =>
    Response.json(
      url.pathname.endsWith('capabilities')
        ? { available: false }
        : url.pathname.endsWith('schema')
          ? schema
          : response
    )
  );
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByRole('button', { name: 'Call method' }));
  await screen.findByLabelText('Cap’n Proto response JSON');
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  fireEvent.click(screen.getByRole('button', { name: 'Add step' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add step' }));
  fireEvent.change(screen.getByLabelText('Step 3 request JSON'), { target: { value: '{bad}' } });
  const review = screen.getByRole('button', { name: 'Review plan' });
  review.focus();
  fireEvent.click(review);
  expect(screen.getByRole('alert')).toHaveTextContent('Step 3 JSON is invalid.');
  expect(review).toHaveFocus();
  expect(
    within(screen.getByRole('tablist', { name: 'Cap’n Proto workspace pane' })).getByRole('tab', {
      name: 'Response',
    })
  ).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('Cap’n Proto request JSON')).not.toHaveFocus();
  expect(screen.queryByRole('button', { name: 'Run reviewed plan' })).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.filter(([url]) => url.pathname.endsWith('/call'))).toHaveLength(1);
});

it('uses the compact picker to change methods without connecting, and resets the request pane', async () => {
  const fetchMock = vi.fn(async (url: URL) => {
    if (url.pathname.endsWith('capabilities')) return Response.json({ available: false });
    if (url.pathname.endsWith('schema'))
      return Response.json({
        ...schema,
        methods: [method, { ...method, ordinal: 2, name: 'next' }],
      });
    return Response.json(response);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.change(screen.getByLabelText('Cap’n Proto request JSON'), {
    target: { value: '{"a":1}' },
  });
  const panes = screen.getByRole('tablist', { name: 'Cap’n Proto workspace pane' });
  fireEvent.click(within(panes).getByRole('tab', { name: 'Response' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Cap’n Proto method' }), {
    target: { value: `${method.interfaceId}/2` },
  });
  expect(screen.getByRole('button', { name: 'example.capnp:Workbench next' })).toHaveAttribute(
    'aria-current',
    'true'
  );
  expect(screen.getByLabelText('Cap’n Proto request JSON')).toHaveValue('{}');
  expect(within(panes).getByRole('tab', { name: 'Request' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  expect(fetchMock.mock.calls.some(([url]) => url.pathname.endsWith('/call'))).toBe(false);
});

it('restores per-method JSON, bindings and plan edits but never restores a reviewed plan', async () => {
  const fetchMock = vi.fn(async (url: URL) =>
    Response.json(
      url.pathname.endsWith('capabilities')
        ? { available: true }
        : {
            ...schema,
            methods: [
              { ...method, implicitParameters: ['T'] },
              { ...method, ordinal: 2, name: 'other' },
            ],
          }
    )
  );
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  const params = '{"a":9007199254740993,"escape":"\\u00f0","nested":[{},1.20e-2]}';
  const editor = screen.getByLabelText('Cap’n Proto request JSON');
  fireEvent.change(editor, { target: { value: params } });
  fireEvent.click(screen.getByRole('button', { name: 'Format JSON' }));
  const formatted =
    '{\n  "a": 9007199254740993,\n  "escape": "\\u00f0",\n  "nested": [\n    {},\n    1.20e-2\n  ]\n}';
  expect(editor).toHaveValue(formatted);
  fireEvent.change(screen.getByLabelText('Selected method method type T'), {
    target: { value: 'Text' },
  });
  const panel = screen.getByText('Generic type bindings & capability plan');
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  fireEvent.click(screen.getByRole('button', { name: 'Add step' }));
  fireEvent.change(screen.getByLabelText('Step 2 method'), {
    target: { value: `${method.interfaceId}/2` },
  });
  fireEvent.change(screen.getByLabelText('Step 2 request JSON'), { target: { value: params } });
  fireEvent.click(screen.getByRole('button', { name: 'Review plan' }));
  expect(screen.getByRole('button', { name: 'Run reviewed plan' })).toBeEnabled();
  fireEvent.click(panel);
  await waitFor(() => expect(screen.queryByLabelText('Cap’n Proto advanced calls')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'example.capnp:Workbench add' }));
  expect(editor).toHaveValue(formatted);
  fireEvent.click(screen.getByRole('button', { name: 'example.capnp:Workbench other' }));
  expect(editor).toHaveValue('{}');
  const filter = screen.getByRole('searchbox', { name: 'Find a method' });
  fireEvent.change(filter, { target: { value: 'add' } });
  fireEvent.keyDown(filter, { key: 'Enter' });
  expect(editor).toHaveValue(formatted);
  expect(screen.getByText(/Method draft restored/)).toBeVisible();
  fireEvent.click(screen.getByText('Generic type bindings & capability plan'));
  expect(await screen.findByLabelText('Selected method method type T')).toHaveValue('Text');
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  expect(screen.getByLabelText('Step 2 request JSON')).toHaveValue(params);
  expect(screen.queryByRole('button', { name: 'Run reviewed plan' })).toBeNull();
  expect(fetchMock.mock.calls.some(([url]) => url.pathname.endsWith('/call'))).toBe(false);
  expect(localStorage.length).toBe(0);
});

it('counts only successful plan steps, exposes failure context and distinguishes a failed call', async () => {
  const step = { interfaceId: method.interfaceId, ordinal: 1 };
  const fetchMock = vi.fn(async (url: URL, options?: RequestInit) => {
    if (url.pathname.endsWith('capabilities')) return Response.json({ available: true });
    if (url.pathname.endsWith('schema')) return Response.json(schema);
    if (!JSON.parse(String(options?.body)).steps)
      return new Response('Peer unavailable', { status: 502 });
    return Response.json({
      ...response,
      plan: {
        sentSteps: 2,
        completed: false,
        steps: [
          { ...step, step: 0, result: response.result },
          { ...step, step: 1, result: null, error: 'Rejected by peer' },
        ],
      },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<CapnpWorkbench />);
  await loadFixture();
  fireEvent.click(screen.getByText('Capability call plan · up to 8 steps'));
  fireEvent.click(screen.getByRole('button', { name: 'Add step' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review plan' }));
  expect(readOperationReceipts()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Run reviewed plan' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Step 2 failed: Rejected by peer');
  expect(readOperationReceipts()).toMatchObject([
    { operation: 'capnp', outcome: 'partial', count: 1 },
  ]);
  fireEvent.change(screen.getByLabelText('Step 2 request JSON'), {
    target: { value: '{"private":true}' },
  });
  expect(screen.getByText(/Editor changed/)).toBeVisible();
  fireEvent.keyDown(screen.getByLabelText('Cap’n Proto request JSON'), {
    key: 'Enter',
    metaKey: true,
  });
  expect(await screen.findByText('Peer unavailable')).toHaveAttribute('role', 'alert');
  expect(readOperationReceipts()).toHaveLength(2);
  expect(readOperationReceipts()[0]).toMatchObject({
    operation: 'capnp',
    outcome: 'failed',
    count: 0,
  });
  expect(JSON.stringify(readOperationReceipts())).not.toMatch(/private|peer|localhost/i);
});
