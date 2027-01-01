import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GraphButton } from './GraphButton';
import { graphSVG, layout, maxBytes, overview, pointer, readGraph, width } from './json-graph';

beforeEach(() => {
  // jsdom does not implement native dialog focus or the top layer.
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

it('keeps ordered, duplicate and escaped properties without converting numeric tokens', () => {
  const source = String.raw`{"7":9007199254740993123,"2":1.40e-3,"a/~":[{"":false}],"x":null,"\u0078":{"__proto__":"\n"}}`;
  const { root, fields } = readGraph(source);
  expect(root.children.map((c) => c.key)).toEqual(['7', '2', 'a/~', 'x', 'x']);
  expect(fields.slice(1, 3).map((f) => source.slice(f.start, f.end))).toEqual([
    '9007199254740993123',
    '1.40e-3',
  ]);
  expect(fields.map(pointer)).toContainEqual({ path: '/a~1~0/0/', ambiguous: false });
  expect(
    fields
      .map(pointer)
      .filter((p) => p.ambiguous)
      .map((p) => p.path)
  ).toEqual(['/x', '/x', '/x/__proto__']);
  expect(readGraph('null').root.type).toBe('null');
  expect(readGraph(' "inside" ').root.value).toBe('inside');
});

it('bounds parsing, pages and initial layout even for broad or deeply nested input', () => {
  const { root, fields } = readGraph(`[${'{"i":1},'.repeat(24999)}0]`);
  expect(fields.length).toBe(50000);
  const graph = layout(root, overview(root), new Map());
  expect(graph.cards.length).toBe(6);
  expect(graph.cards[0]?.rows).toHaveLength(8);
  expect(graph.lines.length).toBe(5);
  for (const card of graph.cards) {
    for (const other of graph.cards) {
      if (card === other) continue;
      expect(
        Math.abs(card.x - other.x) >= width ||
          card.y + card.height <= other.y ||
          other.y + other.height <= card.y
      ).toBe(true);
    }
  }
  expect(() => readGraph(`[${'1,'.repeat(49999)}2]`)).toThrow(/50,000/);
  expect(() => readGraph(`${'['.repeat(129)}0${']'.repeat(129)}`)).toThrow(/128/);
  expect(() => readGraph(`"${'é'.repeat(maxBytes / 2)}"`)).toThrow(/2 MiB/);
  expect(() => readGraph('{"secret":}')).toThrow(/^Expected one complete JSON value/);
});

it('exports only visible rows and escapes hostile text in standalone SVG', () => {
  const { root } = readGraph('{"</text><script>":"<&","hidden":{"secret":"omitted"}}');
  const svg = graphSVG(layout(root, new Set([root]), new Map()));
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(xml.querySelector('parsererror,script,foreignObject')).toBeNull();
  expect(xml.documentElement.textContent).toContain('</text><script>');
  expect(svg).not.toContain('secret');
});

it('opens one immutable snapshot, finds off-page values, copies a pointer and exact tokens', async () => {
  const text = `{"a/b":[${'0,'.repeat(12)}900719925474099399]}`;
  const source = vi.fn(() => text);
  const view = render(<GraphButton name="Event" source={source} />);
  expect(source).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Graph' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'JSON graph' }));
  view.rerender(<GraphButton name="Event" source="false" />);
  expect(source).toHaveBeenCalledTimes(1);
  fireEvent.click(dialog.getByRole('button', { name: 'Collapse' }));
  const search = dialog.getByRole('searchbox');
  fireEvent.change(search, { target: { value: '900719' } });
  expect(dialog.getByText('/a~1b/12')).toBeVisible();
  fireEvent.change(search, { target: { value: '/a~1b/0' } });
  expect(dialog.getByText('/a~1b/0')).toBeVisible();
  fireEvent.change(search, { target: { value: '/a~1b/12' } });
  expect(dialog.getByText('/a~1b/12')).toBeVisible();
  fireEvent.click(dialog.getByText('Copy path'));
  await dialog.findByText('Path copied.');
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('/a~1b/12');
  fireEvent.click(dialog.getByText('Copy value'));
  await dialog.findByText('JSON copied.');
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('900719925474099399');
  fireEvent.click(dialog.getByText('Source'));
  expect(dialog.getByText('900719925474099399').tagName).toBe('PRE');
  fireEvent.click(dialog.getByRole('button', { name: 'Close JSON graph' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps ordinary text quiet and suppresses ambiguous pointers without losing values', async () => {
  const view = render(<GraphButton name="Event" source="200 OK" optional />);
  expect(screen.queryByRole('button')).toBeNull();
  view.rerender(<GraphButton name="Event" source='{"a":1,"a":2}' optional />);
  fireEvent.click(screen.getByRole('button', { name: 'Graph' }));
  const search = await screen.findByRole('searchbox');
  fireEvent.change(search, { target: { value: '/a' } });
  expect(screen.getByText('1/2')).toBeVisible();
  fireEvent.keyDown(search, { key: 'Enter', shiftKey: true });
  expect(screen.getByText('2/2')).toBeVisible();
  expect(screen.getByText('2', { selector: 'code' }).closest('button')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(screen.getByText('Copy path')).toBeDisabled();
  expect(screen.getByText('Copy value')).toBeEnabled();
});
