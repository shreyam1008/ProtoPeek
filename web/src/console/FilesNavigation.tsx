import { Link } from '@tanstack/react-router';
import { ArrowDownToLine, Radio } from 'lucide-react';
import { DirectoryPicker, OpenFolder } from './DirectoryPicker';
import './files-navigation.css';

declare module '@tanstack/history' {
  interface HistoryState {
    openMedia?: boolean;
    mediaInvocation?: boolean;
  }
}

export function FilesNavigation() {
  return (
    <nav className="pp-download-modes" aria-label="Files workflows">
      <Link to="/downloader" preload={false}>
        <ArrowDownToLine size={16} aria-hidden="true" /> Downloads
      </Link>
      <Link to="/files/local" preload={false}>
        <Radio size={17} aria-hidden="true" /> Local transfer
      </Link>
    </nav>
  );
}

export function SaveFolder({
  value,
  fallback,
  onChange,
  onError,
}: {
  value: string;
  fallback?: string;
  onChange: (path: string) => void;
  onError: (error: string) => void;
}) {
  const download = fallback !== undefined;
  const id = download ? 'download-destination' : 'share-directory';
  const directory = value.trim() || fallback || '';
  return (
    <div className="pp-files-folder">
      <label htmlFor={id}>{download ? 'Save to' : 'Receive folder'}</label>
      <OpenFolder path={directory} onError={onError} />
      <div className="pp-folder-path" title={directory}>
        <input
          id={id}
          aria-label={download ? 'Destination folder' : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={4096}
          placeholder={fallback || 'Choose a folder'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <span aria-hidden="true">
          <bdi>{directory}</bdi>
        </span>
      </div>
      <DirectoryPicker compact initialPath={directory} onChoose={onChange} />
    </div>
  );
}

export function timeLeft(seconds: number) {
  if (!seconds) return '—';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}
