import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Maximize,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  type Field,
  graphSVG,
  label,
  layout,
  maxBytes,
  maxCards,
  overview,
  pageSize,
  pointer,
  preview,
  readGraph,
  width,
} from './json-graph';
import './json-graph.css';

export default function JsonGraph({
  name,
  text,
  onClose,
}: {
  name: string;
  text?: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [input, setInput] = useState('');
  const [source, setSource] = useState(text);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const parsed = useMemo(() => {
    if (source === undefined) return null;
    try {
      return readGraph(source);
    } catch (cause) {
      return cause instanceof Error ? cause.message : 'Unable to graph this JSON.';
    }
  }, [source]);
  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="pp-graph"
      aria-label="JSON graph"
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="jg-top">
        <strong>JSON graph</strong>
        <span>{name}</span>
        {text === undefined && typeof parsed === 'object' && parsed && (
          <button type="button" onClick={() => setSource(undefined)}>
            Open another
          </button>
        )}
        <button type="button" aria-label="Close JSON graph" onClick={onClose}>
          <X />
        </button>
      </div>
      {typeof parsed === 'string' && <p role="alert">{parsed} The original stays unchanged.</p>}
      {parsed && typeof parsed !== 'string' && source !== undefined ? (
        <Explorer data={parsed} source={source} />
      ) : (
        text === undefined && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              generation.current++;
              setError('');
              setSource(input);
            }}
          >
            <label htmlFor="graph-input">
              Paste a JSON response or choose a local file (up to 2 MiB).
            </label>
            <textarea
              id="graph-input"
              spellCheck={false}
              autoComplete="off"
              maxLength={maxBytes + 1}
              value={input}
              onChange={(event) => {
                generation.current++;
                setInput(event.target.value);
                setSource(undefined);
                setError('');
              }}
            />
            <input
              type="file"
              aria-label="Choose JSON file"
              accept=".json,application/json"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                const current = ++generation.current;
                event.currentTarget.value = '';
                if (file.size > maxBytes) return setError('Choose a file up to 2 MiB.');
                try {
                  const value = new TextDecoder('utf-8', { fatal: true }).decode(
                    await file.arrayBuffer()
                  );
                  if (current !== generation.current) return;
                  setError('');
                  setInput(value);
                  setSource(value);
                } catch {
                  if (current === generation.current) setError('Could not read the file as UTF-8.');
                }
              }}
            />
            {error && <span role="alert">{error}</span>}
            <button type="submit" disabled={!input.trim()}>
              Show graph
            </button>
            <small>Processed in this tab. Closing the graph discards this input.</small>
          </form>
        )
      )}
    </dialog>
  );
}

function Explorer({
  data: { root, fields },
  source,
}: {
  data: ReturnType<typeof readGraph>;
  source: string;
}) {
  const [start, setStart] = useState(root);
  const [selected, setSelected] = useState(root);
  function initial(field: Field) {
    return window.innerWidth < 620 ? new Set([field]) : overview(field);
  }
  const [open, setOpen] = useState(() => initial(root));
  const [pages, setPages] = useState(new Map<Field, number>());
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [raw, setRaw] = useState(false);
  const [notice, setNotice] = useState('');
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const target = useRef<Field | null>(root);
  const copyId = useRef(0);
  const graph = useMemo(() => layout(start, open, pages), [start, open, pages]);
  const { path, ambiguous } = useMemo(() => pointer(selected), [selected]);
  const container = selected.type === 'array' || selected.type === 'object';
  const matches = useMemo(() => {
    const q = query.toLowerCase();
    return q
      ? fields.filter(
          (f) =>
            (f.parent && f.key.toLowerCase().includes(q)) ||
            (!(f.type === 'array' || f.type === 'object') && f.value.toLowerCase().includes(q))
        )
      : [];
  }, [fields, query]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view || raw) return;
    const card = graph.cards.find((c) => c.field === target.current);
    if (card) {
      view.scrollLeft = (card.x + width / 2) * zoom - view.clientWidth / 2;
      view.scrollTop = (card.y + card.height / 2) * zoom - view.clientHeight / 2;
      target.current = null;
    }
  }, [graph, zoom, raw]);
  function select(field: Field) {
    copyId.current++;
    setSelected(field);
    setNotice('');
  }
  function focus(field: Field, row = field) {
    setStart(field);
    setPages(new Map([[field, Math.floor(row === field ? 0 : row.index / pageSize)]]));
    setOpen(
      row === field ? initial(field) : new Set([field, ...(row.children.length ? [row] : [])])
    );
    target.current = field;
    setRaw(false);
    setZoom(1);
    select(row);
  }
  function showHit(n: number) {
    const hit = matches[n];
    setIndex(n);
    if (hit) focus(hit.parent ?? hit, hit);
  }
  function toggle(row: Field) {
    select(row);
    if (!row.children.length) return;
    const next = new Set(open);
    if (next.has(row)) {
      next.delete(row);
      target.current = row.parent ?? row;
    } else {
      if (graph.cards.length >= maxCards) {
        setNotice('40 cards open. Focus this branch or collapse others.');
        return;
      }
      next.add(row);
      target.current = row;
    }
    // Drop hidden descendants, including those from previous pages.
    setOpen(new Set(layout(start, next, pages).cards.map((c) => c.field)));
  }
  function scale(value: number) {
    target.current =
      graph.cards.find((c) => c.field === selected || c.rows.includes(selected))?.field ?? start;
    setZoom(Math.min(2, Math.max(0.05, value)));
  }
  async function copy(value: string, what: string) {
    const id = ++copyId.current;
    try {
      await navigator.clipboard.writeText(value);
      if (id === copyId.current) setNotice(`${what} copied.`);
    } catch {
      if (id === copyId.current) setNotice('Clipboard unavailable. Select the text to copy it.');
    }
  }
  function save() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([graphSVG(graph)], { type: 'image/svg+xml' }));
    a.download = 'protopeek-graph.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const advance = (step: number) =>
    showHit(((index < 0 && step < 0 ? 0 : index) + step + matches.length) % matches.length);
  return (
    <>
      <div className="jg-tools">
        <div className="jg-search">
          <Search />
          <input
            type="search"
            aria-label="Search JSON keys and values"
            title="Press Enter for the next match or Shift+Enter for the previous one"
            maxLength={4096}
            placeholder="Find key or value"
            spellCheck={false}
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(-1);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches.length) advance(event.shiftKey ? -1 : 1);
            }}
          />
          <small role="status">
            {query ? `${index < 0 ? '' : `${index + 1}/`}${matches.length}` : ''}
          </small>
          <button
            type="button"
            aria-label="Previous match"
            disabled={!matches.length}
            onClick={() => advance(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Next match"
            disabled={!matches.length}
            onClick={() => advance(1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div>
          <button type="button" onClick={() => focus(root)}>
            Root
          </button>
          {start.parent && (
            <button type="button" onClick={() => focus(start.parent ?? root, start)}>
              Up
            </button>
          )}
          <button
            type="button"
            disabled={raw}
            onClick={() => {
              select(start);
              target.current = start;
              setOpen(open.size > 1 ? new Set([start]) : overview(start));
              setPages(new Map());
            }}
          >
            {open.size > 1 ? 'Collapse' : 'Overview'}
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            disabled={raw || zoom <= 0.05}
            onClick={() => scale(zoom / 1.25)}
          >
            <Minus />
          </button>
          <button type="button" aria-label="Actual size" disabled={raw} onClick={() => scale(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={raw || zoom >= 2}
            onClick={() => scale(zoom * 1.25)}
          >
            <Plus />
          </button>
          <button
            type="button"
            aria-label="Fit graph"
            disabled={raw}
            onClick={() => {
              const el = viewport.current;
              if (el) scale(Math.min(1, el.clientWidth / graph.w, el.clientHeight / graph.h));
            }}
          >
            <Maximize />
          </button>
          <button
            type="button"
            title="Save visible cards and values as SVG"
            disabled={raw}
            onClick={save}
          >
            <Download /> SVG
          </button>
        </div>
      </div>
      {raw ? (
        <pre className="jg-raw">{source.slice(selected.start, selected.end)}</pre>
      ) : (
        <section
          className="jg-view"
          ref={viewport}
          aria-label="JSON branches"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Arrow keys scroll the graph in both directions.
          tabIndex={0}
          onPointerDown={(event) => {
            if (
              event.pointerType !== 'mouse' ||
              event.button !== 0 ||
              (event.target as Element).closest('button')
            )
              return;
            const el = event.currentTarget;
            drag.current = { x: el.scrollLeft + event.clientX, y: el.scrollTop + event.clientY };
            el.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!drag.current) return;
            event.currentTarget.scrollLeft = drag.current.x - event.clientX;
            event.currentTarget.scrollTop = drag.current.y - event.clientY;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <div className="jg-size" style={{ width: graph.w * zoom, height: graph.h * zoom }}>
            <div
              className="jg-world"
              style={{ width: graph.w, height: graph.h, transform: `scale(${zoom})` }}
            >
              <svg width={graph.w} height={graph.h} aria-hidden="true">
                {graph.lines.map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
              {graph.cards.map(({ field, rows, x, y, page }) => (
                <div
                  key={field.start}
                  className="jg-card"
                  style={{ left: x, top: y, width }}
                  data-active={field === selected}
                >
                  <button type="button" className="jg-heading" onClick={() => select(field)}>
                    <b>{label(field)}</b>
                    <small>
                      {field.type} {field.children.length || ''}
                    </small>
                  </button>
                  {(rows.length ? rows : [field]).map((row) => (
                    <button
                      type="button"
                      className="jg-row"
                      key={row.start}
                      aria-expanded={row.children.length ? open.has(row) : undefined}
                      aria-pressed={row === selected}
                      onClick={() => toggle(row)}
                    >
                      {rows.length > 0 && <span>{label(row)}</span>}
                      <code data-type={row.type}>{preview(row)}</code>
                      {row.children.length > 0 && (open.has(row) ? <Minus /> : <Plus />)}
                    </button>
                  ))}
                  {field.children.length > pageSize && (
                    <div className="jg-pages">
                      {[-1, 1].map((step) => (
                        <button
                          type="button"
                          key={step}
                          aria-label={step < 0 ? 'Previous page' : 'Next page'}
                          disabled={
                            step < 0 ? !page : (page + 1) * pageSize >= field.children.length
                          }
                          onClick={() => {
                            select(field);
                            target.current = field;
                            const next = new Map(pages).set(field, page + step);
                            setPages(next);
                            setOpen(new Set(layout(start, open, next).cards.map((c) => c.field)));
                          }}
                        >
                          {step === -1 ? <ChevronLeft /> : <ChevronRight />}
                        </button>
                      ))}
                      <small>
                        {page * pageSize + 1}–{page * pageSize + rows.length} of{' '}
                        {field.children.length}
                      </small>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      <div className="jg-detail">
        <div>
          <b>{selected.type}</b>
          <code>{path || 'Root'}</code>
          {ambiguous && <span>Duplicate key · ambiguous path</span>}
        </div>
        <div>
          <button
            type="button"
            onClick={() => {
              target.current = selected.parent ?? start;
              setRaw(!raw);
            }}
          >
            {raw ? 'Graph' : 'Source'}
          </button>
          {container && selected !== start && (
            <button type="button" onClick={() => focus(selected)}>
              Focus
            </button>
          )}
          <button
            type="button"
            disabled={!path || ambiguous}
            title="Copy JSON Pointer"
            onClick={() => void copy(path, 'Path')}
          >
            Copy path
          </button>
          <button
            type="button"
            onClick={() => void copy(source.slice(selected.start, selected.end), 'JSON')}
          >
            <Copy /> Copy value
          </button>
        </div>
      </div>
      {notice && (
        <div role="status" className="jg-notice">
          {notice}
        </div>
      )}
    </>
  );
}
