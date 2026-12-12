import { useLocation, useSearch } from '@tanstack/react-router';
import { Activity, lazy, Suspense, useEffect, useState } from 'react';
import { publishDownloadMode } from './download-mode';
import { FilesNavigation } from './FilesNavigation';
import './download-workspace.css';
const FileDownloader = lazy(() => import('./FileDownloader'));
const MediaDownloader = lazy(() => import('./MediaDownloader'));

export function Downloader() {
  const { mediaTool } = useSearch({ from: '/downloader' });
  const openMedia = useLocation({ select: ({ state }) => state.openMedia === true });
  const [mode, setMode] = useState<'files' | 'media'>(mediaTool || openMedia ? 'media' : 'files');
  const [both, setBoth] = useState(false);
  useEffect(() => {
    if (mediaTool) setMode('media');
  }, [mediaTool]);
  useEffect(() => {
    publishDownloadMode(mode);
  }, [mode]);
  useEffect(() => () => publishDownloadMode('files'), []);
  return (
    <div className="pp-download-workspace">
      <FilesNavigation
        mode={mode}
        onSelect={(view) => {
          if (mode !== view) setBoth(true);
          setMode(view);
        }}
      />
      {/* Keep drafts in this route only. Hidden views disconnect their observers. */}
      {(['files', 'media'] as const).map((view) =>
        both || mode === view ? (
          <Activity key={view} mode={mode === view ? 'visible' : 'hidden'}>
            <Suspense fallback={<p role="status">Loading downloads…</p>}>
              {view === 'files' ? <FileDownloader /> : <MediaDownloader initialTool={mediaTool} />}
            </Suspense>
          </Activity>
        ) : null
      )}
    </div>
  );
}
