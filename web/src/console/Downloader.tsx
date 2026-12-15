import { useLocation, useSearch } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { FilesNavigation } from './FilesNavigation';
import './download-workspace.css';
const FileDownloader = lazy(() => import('./FileDownloader'));

export function Downloader() {
  const { mediaTool } = useSearch({ from: '/downloader' });
  const { openMedia, mediaInvocation } = useLocation({ select: ({ state }) => state });
  const tool = mediaTool ?? (openMedia ? 'native-go' : undefined);
  return (
    <div className="pp-download-workspace">
      <FilesNavigation />
      <Suspense fallback={<p role="status">Loading downloads…</p>}>
        <FileDownloader initialTool={tool} selection={`${tool}:${!!mediaInvocation}`} />
      </Suspense>
    </div>
  );
}
