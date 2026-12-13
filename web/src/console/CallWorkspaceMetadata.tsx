import { KeyRound, Plus, X } from 'lucide-react';
import type { MetadataEntry } from '@/shared/types';
import { useFieldRows } from './protocol-field-rows';

export default function MetadataEditor({
  metadata,
  onMetadataChange,
  onAddMetadata,
  onRemoveMetadata,
}: {
  metadata: MetadataEntry[];
  onMetadataChange: (index: number, value: MetadataEntry) => void;
  onAddMetadata: (entry?: MetadataEntry) => void;
  onRemoveMetadata: (index: number) => void;
}) {
  const { rows, addButton, add, advance, focus } = useFieldRows(metadata, onAddMetadata);
  function addBearer() {
    const existing = metadata.findIndex(
      (entry) => entry.name.trim().toLowerCase() === 'authorization'
    );
    if (existing < 0) onAddMetadata({ name: 'authorization', value: 'Bearer ' });
    focus(existing < 0 ? metadata.length : existing, true);
  }

  return (
    <>
      <div className="pp-editor-toolbar">
        <span>Outgoing metadata</span>
        <div>
          <button type="button" onClick={addBearer}>
            <KeyRound aria-hidden="true" /> Bearer auth
          </button>
          <button type="button" ref={addButton} onClick={add}>
            <Plus aria-hidden="true" /> Add field
          </button>
        </div>
      </div>
      <div className="pp-metadata-rows" ref={rows}>
        {metadata.map((entry, index) => (
          <div
            className="pp-metadata-row"
            // biome-ignore lint/suspicious/noArrayIndexKey: editable metadata entries have positional identity
            key={index}
          >
            <label>
              <span className="sr-only">Metadata key {index + 1}</span>
              <input
                value={entry.name}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) =>
                  onMetadataChange(index, { ...entry, name: event.target.value })
                }
                onKeyDown={(event) => advance(event, index)}
                placeholder="authorization"
              />
            </label>
            <label>
              <span className="sr-only">Metadata value {index + 1}</span>
              <input
                value={entry.value}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) =>
                  onMetadataChange(index, { ...entry, value: event.target.value })
                }
                onKeyDown={(event) => advance(event, index, true)}
                placeholder="Bearer …"
              />
            </label>
            <button
              type="button"
              className="pp-icon-button"
              aria-label={`Remove metadata field ${index + 1}`}
              onClick={() => {
                onRemoveMetadata(index);
                focus(Math.min(index, metadata.length - 2));
              }}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        ))}
        {metadata.length === 0 ? (
          <p className="pp-empty-copy">No metadata. Add auth, tracing, or routing keys.</p>
        ) : null}
        <p className="pp-secret-note">
          Sensitive metadata stays live here but is redacted from saved requests, history, and
          exports.
        </p>
      </div>
    </>
  );
}
