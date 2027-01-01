import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';

const JsonGraph = lazy(() => import('./JsonGraph'));

// Mixed text/binary workbenches only offer the action for plausible JSON text.
// Full validation and serialization happen once, on demand, even on a live stream.
export function GraphButton({
  name,
  source,
  optional,
  className,
  label,
}: {
  name: string;
  source?: string | (() => string);
  optional?: boolean;
  className?: string;
  label?: string;
}) {
  const [snapshot, setSnapshot] = useState<{ name: string; text?: string } | null>(null);
  const [failed, setFailed] = useState(false);
  if (
    optional &&
    (typeof source !== 'string' ||
      !/^\s*(?:[{"[]|(?:-?\d[\d.eE+-]*|true|false|null)\s*$)/.test(source))
  )
    return null;
  return (
    <>
      <button
        type="button"
        className={className}
        aria-haspopup="dialog"
        title={`Explore ${name} as a JSON graph`}
        onClick={() => {
          try {
            setFailed(false);
            setSnapshot({ name, text: typeof source === 'function' ? source() : source });
          } catch {
            setFailed(true);
          }
        }}
      >
        {label ?? (source === undefined ? 'Open JSON' : 'Graph')}
      </button>
      {failed && <span role="alert">Could not prepare this JSON. Check the export limits.</span>}
      {snapshot &&
        createPortal(
          <Suspense fallback={<span role="status">Opening JSON graph…</span>}>
            <JsonGraph {...snapshot} onClose={() => setSnapshot(null)} />
          </Suspense>,
          document.body
        )}
    </>
  );
}
