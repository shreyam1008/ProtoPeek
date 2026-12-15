import { Link } from '@tanstack/react-router';
import { ArrowDownToLine, Play, Send } from 'lucide-react';
import './files-navigation.css';

declare module '@tanstack/history' {
  interface HistoryState {
    openMedia?: boolean;
    mediaInvocation?: boolean;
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
        const files = view === 'files';
        const label = files ? 'File downloads' : 'Media, galleries & webpages';
        const Icon = files ? ArrowDownToLine : Play;
        const content = (
          <>
            <Icon size={16} aria-hidden="true" />
            {files ? 'Downloads' : 'Media'}
          </>
        );
        return onSelect ? (
          <button
            type="button"
            key={view}
            aria-label={label}
            aria-pressed={mode === view}
            onClick={() => onSelect(view)}
          >
            {content}
          </button>
        ) : (
          <Link
            key={view}
            aria-label={label}
            to="/downloader"
            state={{ openMedia: !files }}
            preload={false}
          >
            {content}
          </Link>
        );
      })}
      <Link to="/files/local" preload={false}>
        <Send size={16} aria-hidden="true" /> Local transfer
      </Link>
    </nav>
  );
}
