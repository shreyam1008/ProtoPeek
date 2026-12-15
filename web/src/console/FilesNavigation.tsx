import { Link } from '@tanstack/react-router';
import { ArrowDownToLine, Send } from 'lucide-react';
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
        <Send size={16} aria-hidden="true" /> Local transfer
      </Link>
    </nav>
  );
}
