import { rankItem, rankings } from '@tanstack/match-sorter-utils';
import { Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { commandDestinationFeatures } from './app/feature-commands';
import type { FeatureRoute } from './app/feature-registry';
import { type LibraryEntry, library, matchesTool } from './extension-library';
import { type DiagnosticMode, diagnosticModes } from './network-diagnostics';
import { useDialogFocus } from './use-dialog-focus';

export type PaletteAction = {
  id: string;
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
};

export function CommandPalette({
  open,
  actions,
  onClose,
  loadExtraActions,
  onNavigate,
  onExtension,
}: {
  open: boolean;
  actions: PaletteAction[];
  onClose: () => void;
  loadExtraActions?: () => Promise<PaletteAction[]>;
  onNavigate?: (route: FeatureRoute, mode?: DiagnosticMode) => void;
  onExtension?: (entry: LibraryEntry) => void;
}) {
  const [extraActions, setExtraActions] = useState<PaletteAction[]>([]);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let current = true;
    setExtraActions([]);
    setLoadError('');
    if (open && loadExtraActions)
      void loadExtraActions()
        .then((items) => {
          if (current) setExtraActions(items);
        })
        .catch(() => {
          if (current)
            setLoadError('Saved request search is unavailable. Other commands still work.');
        });
    return () => {
      current = false;
    };
  }, [open, loadExtraActions]);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const paletteRef = useRef<HTMLElement | null>(null);
  const resultListId = useId();
  useDialogFocus(open, onClose, paletteRef, inputRef);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
  }, [open]);

  const visibleActions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const routeActions: PaletteAction[] = onNavigate
      ? commandDestinationFeatures.map((feature) => ({
          id: feature.id,
          label: feature.command.label,
          keywords: feature.command.keywords,
          run: () => onNavigate(feature.route),
        }))
      : [];
    const diagnosticActions: PaletteAction[] = onNavigate
      ? diagnosticModes.map(([mode, label, detail]) => ({
          id: `diagnostic-${mode}`,
          label: `Diagnose: ${label}`,
          keywords: detail,
          run: () => onNavigate('/network/diagnostics', mode),
        }))
      : [];
    const allActions = [
      ...routeActions.slice(0, 4),
      ...actions,
      ...routeActions.slice(4),
      ...diagnosticActions,
      ...extraActions,
    ];
    if (!normalized) return allActions;
    const tokens = normalized.split(/\s+/).slice(0, 12);
    const commandCount = allActions.length;
    if (onExtension && normalized.length > 1) {
      for (const entry of library) {
        if (!matchesTool(entry, tokens)) continue;
        allActions.push({
          id: `extension-${entry.id}`,
          label: `${entry.managed ? 'Manage' : 'Set up'} ${entry.name}`,
          hint: entry.media ? 'Files' : 'Extensions',
          run: () => onExtension(entry),
        });
      }
    }
    return allActions
      .map((action, index) => {
        // Allow abbreviations in names, but don't stitch fuzzy matches across unrelated
        // keywords. A literal alias like "curl" should beat "Cloudflare tunnel".
        const aliases = action.keywords?.toLowerCase() ?? '';
        const ranks = tokens.map((token) =>
          Math.max(
            rankItem(action.label, token).rank,
            aliases.includes(token) ? rankings.CONTAINS : 0
          )
        );
        const labelRank = rankItem(action.label, normalized).rank;
        const score = ranks.reduce((sum, rank) => sum + rank, 0);
        // A matching setup is more useful than a fuzzy result, but a direct
        // workbench alias (curl, aria2) should still open the tool itself.
        const weakest = index < commandCount ? Math.min(...ranks) : rankings.CONTAINS - 0.5;
        return { action, index, score, labelRank, weakest };
      })
      .filter(({ weakest }) => weakest > rankings.NO_MATCH)
      .sort(
        (a, b) =>
          b.weakest - a.weakest ||
          b.score - a.score ||
          b.labelRank - a.labelRank ||
          a.index - b.index
      )
      .map(({ action }) => action);
  }, [actions, extraActions, query, onNavigate, onExtension]);
  const visibleActiveIndex = activeIndex < visibleActions.length ? activeIndex : 0;
  const activeAction = visibleActions[visibleActiveIndex];

  useEffect(() => {
    if (!open || !activeAction) return;
    document
      .getElementById(`${resultListId}-result-${visibleActiveIndex}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeAction, resultListId, visibleActiveIndex]);

  if (!open) return null;

  function run(action: PaletteAction) {
    onClose();
    action.run();
  }

  return (
    <div className="pp-command-backdrop">
      <button
        type="button"
        className="pp-command-dismiss"
        aria-label="Close command palette"
        onClick={onClose}
      />
      <section
        ref={paletteRef}
        className="pp-command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="ProtoPeek commands"
      >
        <div className="pp-command-search">
          <Search aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            maxLength={256}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-activedescendant={
              activeAction ? `${resultListId}-result-${visibleActiveIndex}` : undefined
            }
            aria-controls={resultListId}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                if (visibleActions.length) {
                  setActiveIndex((visibleActiveIndex + 1) % visibleActions.length);
                }
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                if (visibleActions.length) {
                  setActiveIndex(
                    (visibleActiveIndex - 1 + visibleActions.length) % visibleActions.length
                  );
                }
              } else if (event.key === 'Enter' && activeAction) {
                event.preventDefault();
                run(activeAction);
              }
            }}
            placeholder="Search tools, tasks and saved requests"
            autoComplete="off"
            spellCheck={false}
            aria-label="Search commands"
          />
          <button type="button" aria-label="Close command palette" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        <div id={resultListId} className="pp-command-list" role="listbox" aria-label="Commands">
          {visibleActions.length ? (
            visibleActions.map((action, index) => (
              <button
                key={action.id}
                id={`${resultListId}-result-${index}`}
                type="button"
                role="option"
                className={action === activeAction ? 'is-active' : undefined}
                aria-selected={action === activeAction}
                onPointerMove={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={() => run(action)}
              >
                <span>{action.label}</span>
                {action.hint ? <kbd>{action.hint}</kbd> : null}
              </button>
            ))
          ) : (
            <p role="status" aria-live="polite">
              No matching command.
            </p>
          )}
        </div>
        {loadError ? <p role="status">{loadError}</p> : null}
      </section>
    </div>
  );
}
