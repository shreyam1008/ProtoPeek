// Keep offsets into the original document. Object conversion would reorder numeric keys,
// round long numbers and discard all but the last occurrence of a duplicate member.
export type Field = {
  key: string;
  index: number;
  parent?: Field;
  duplicate?: boolean;
  start: number;
  end: number;
  type: 'array' | 'object' | 'string' | 'number' | 'boolean' | 'null';
  value: string;
  children: Field[];
};

export const maxBytes = 2 * 1024 * 1024;

export function readGraph(source: string) {
  if (source.length > maxBytes || new TextEncoder().encode(source).length > maxBytes)
    throw new Error('Graph supports up to 2 MiB. Choose a smaller document.');
  try {
    JSON.parse(source);
  } catch {
    throw new Error(
      'Expected one complete JSON value. Check the source for invalid or missing data.'
    );
  }
  const tokens = source.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]|[^\s"{}[\],:]+/g);
  const fields: Field[] = [];
  function read(token: RegExpExecArray, parent?: Field, key = 'Root', depth = 0): Field {
    if (depth > 128 || fields.length === 50_000)
      throw new Error('Graph supports 50,000 values and 128 levels. Choose a smaller branch.');
    const text = token[0];
    const type =
      text === '{'
        ? 'object'
        : text === '['
          ? 'array'
          : text[0] === '"'
            ? 'string'
            : text === 'null'
              ? 'null'
              : text === 'true' || text === 'false'
                ? 'boolean'
                : 'number';
    const field: Field = {
      key,
      parent,
      type,
      index: parent?.children.length ?? 0,
      start: token.index,
      end: token.index + text.length,
      children: [],
      value: type === 'string' ? JSON.parse(text) : text,
    };
    fields.push(field);
    if (type === 'object' || type === 'array') {
      const keys = new Map<string, Field>();
      for (;;) {
        const next = tokens.next().value as RegExpExecArray;
        if (next[0] === '}' || next[0] === ']') {
          field.end = next.index + 1;
          break;
        }
        const object = type === 'object';
        const name = object ? JSON.parse(next[0]) : String(field.children.length);
        const child = read(
          object ? (tokens.next().value as RegExpExecArray) : next,
          field,
          name,
          depth + 1
        );
        if (object) {
          const prior = keys.get(name);
          if (prior) child.duplicate = prior.duplicate = true;
          keys.set(name, child);
        }
        field.children.push(child);
      }
      field.value = type === 'object' ? `{${field.children.length}}` : `[${field.children.length}]`;
    }
    return field;
  }
  return { root: read(tokens.next().value as RegExpExecArray), fields };
}

export function pointer(field: Field) {
  const parts: string[] = [];
  let ambiguous = false;
  for (let item = field; item.parent; item = item.parent) {
    if (item.duplicate) ambiguous = true;
    parts.push(item.key.replaceAll('~', '~0').replaceAll('/', '~1'));
  }
  return { path: parts.length ? `/${parts.reverse().join('/')}` : '', ambiguous };
}

// Resolve a pasted pointer one level at a time. Building every absolute path can
// multiply a large ancestor key by tens of thousands of descendants.
export function searchGraph(root: Field, fields: Field[], query: string) {
  if (!query) return [];
  if (query.startsWith('/') && !/~(?![01])/.test(query)) {
    let hits = [root];
    for (const part of query.slice(1).split('/')) {
      const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
      hits = hits.flatMap((f) => f.children.filter((child) => child.key === key));
      if (!hits.length) break;
    }
    if (hits.length) return hits;
  }
  const q = query.toLowerCase();
  return fields.filter(
    (f) =>
      (f.parent && f.key.toLowerCase().includes(q)) ||
      (f.type !== 'array' && f.type !== 'object' && f.value.toLowerCase().includes(q))
  );
}

export const pageSize = 8;
export const maxCards = 40;
export const width = 268;
const rowHeight = 34;
const header = 40;
const gap = 68;
const margin = 22;
export function rowsFor(field: Field, page: number) {
  return field.children.slice(page * pageSize, (page + 1) * pageSize);
}

export function overview(root: Field) {
  const open = new Set<Field>([root]);
  for (const field of open) {
    for (const child of rowsFor(field, 0)) {
      if (child.children.length) open.add(child);
      if (open.size >= 6) return open;
    }
  }
  return open;
}

export function layout(root: Field, open: Set<Field>, pages: Map<Field, number>) {
  const cards: {
    field: Field;
    rows: Field[];
    page: number;
    x: number;
    y: number;
    height: number;
  }[] = [];
  const lines: string[] = [];
  let right = 0;
  function branch(field: Field, x: number, top: number) {
    const page = pages.get(field) ?? 0;
    const rows = rowsFor(field, page);
    const height =
      header + rowHeight * (Math.max(1, rows.length) + Number(field.children.length > pageSize));
    const card = { field, rows, page, x, y: top, height };
    cards.push(card);
    right = Math.max(right, x + width);
    let bottom = top;
    const links = [];
    for (const [i, row] of rows.entries()) {
      if (!open.has(row)) continue;
      const child = branch(row, x + width + gap, bottom);
      links.push({ i, end: child.center });
      bottom = child.bottom + margin;
    }
    bottom = Math.max(top + height, bottom - margin);
    const center = (top + bottom) / 2;
    card.y = center - height / 2;
    for (const { i, end } of links) {
      const start = card.y + header + (i + 0.5) * rowHeight;
      const left = x + width;
      const mid = left + gap / 2;
      lines.push(`M${left},${start} C${mid},${start} ${mid},${end} ${left + gap},${end}`);
    }
    return { bottom, center };
  }
  const { bottom } = branch(root, margin, margin);
  return { cards, lines, w: right + margin, h: bottom + margin };
}

export function label(field: Field) {
  if (field.parent?.type === 'array') return `[${field.key}]`;
  return field.key ? JSON.stringify(field.key.slice(0, 128)).slice(1, -1) : '""';
}

export function preview(field: Field) {
  return field.type === 'string'
    ? JSON.stringify(field.value.slice(0, 160))
    : field.value.slice(0, 160);
}

// A stand-alone, inert diagram. Never include hidden branches or the full source.
export function graphSVG(graph: ReturnType<typeof layout>) {
  function xmlText(text: string, limit: number) {
    const chars = Array.from(text);
    const clipped = chars.length > limit ? `${chars.slice(0, limit - 1).join('')}…` : text;
    return clipped.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${graph.w}" height="${graph.h}" font-family="monospace" font-size="12" fill="#12242b">`,
    '<rect width="100%" height="100%" fill="#edf2f4"/>',
    ...graph.lines.map((d) => `<path d="${d}" stroke="#087c75" fill="none" stroke-width="2"/>`),
  ];
  for (const { field, rows, x, y, height, page } of graph.cards) {
    parts.push(
      `<g transform="translate(${x} ${y})"><rect width="${width}" height="${height}" rx="9" stroke="#7c878d" fill="white"/>`,
      `<text x="12" y="25" fill="#05665f" font-weight="bold">${xmlText(label(field), 20)} · ${field.type}</text>`
    );
    for (const [i, row] of (rows.length ? rows : [field]).entries()) {
      parts.push(
        `<text x="12" y="${header + i * rowHeight + 21}">${xmlText(`${label(row)}: ${preview(row)}`, 32)}</text>`
      );
    }
    if (field.children.length > pageSize)
      parts.push(
        `<text x="12" y="${height - 12}">Page ${page + 1} / ${Math.ceil(field.children.length / pageSize)}</text>`
      );
    parts.push('</g>');
  }
  return `${parts.join('')}</svg>`;
}
