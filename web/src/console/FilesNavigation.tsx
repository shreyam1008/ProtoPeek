import { Link } from '@tanstack/react-router';
import './files-navigation.css';

declare module '@tanstack/history' {
  interface HistoryState {
    openMedia?: boolean;
  }
}

type View = 'files' | 'media';

export function FilesNavigation({
  mode,
  onSelect,
}: {
  mode?: View;
  onSelect?: (view: View) => void;
}) {
  return (
    <nav className="pp-download-modes" aria-label="Files workflows">
      {(['files', 'media'] as const).map((view) => {
        const label = view === 'files' ? 'File downloads' : 'Media, galleries & webpages';
        return onSelect ? (
          <button
            type="button"
            key={view}
            aria-pressed={mode === view}
            onClick={() => onSelect(view)}
          >
            {label}
          </button>
        ) : (
          <Link key={view} to="/downloader" state={{ openMedia: view === 'media' }} preload={false}>
            {label}
          </Link>
        );
      })}
      <Link to="/files/local" preload={false}>
        Local transfer <span>· Send & receive</span>
      </Link>
    </nav>
  );
}
