import { useLocation, useSearch } from '@tanstack/react-router';
import { Activity, lazy, Suspense, useEffect, useReducer } from 'react';
import { publishDownloadMode } from './download-mode';
import { FilesNavigation } from './FilesNavigation';
import './download-workspace.css';
const FileDownloader = lazy(() => import('./FileDownloader'));
const MediaDownloader = lazy(() => import('./MediaDownloader'));

type View = 'files' | 'media';
function switchView(previous: { mode: View; both: boolean }, mode: View) {
  return previous.mode === mode ? previous : { mode, both: true };
}

export function Downloader() {
  const { mediaTool } = useSearch({ from: '/downloader' });
  const { openMedia, mediaInvocation } = useLocation({ select: ({ state }) => state });
  const selection = mediaTool && `${mediaTool}:${mediaInvocation === true}`;
  const [{ mode, both }, select] = useReducer(switchView, {
    mode: mediaTool || openMedia === true ? 'media' : 'files',
    both: false,
  });
  useEffect(() => {
    if (selection) select('media');
  }, [selection]);
  useEffect(() => {
    publishDownloadMode(mode);
  }, [mode]);
  useEffect(() => () => publishDownloadMode('files'), []);
  return (
    <div className="pp-download-workspace">
      <FilesNavigation mode={mode} onSelect={select} />
      {/* Keep drafts in this route only. Hidden views disconnect their observers. */}
      {(['files', 'media'] as const).map((view) =>
        both || mode === view ? (
          <Activity key={view} mode={mode === view ? 'visible' : 'hidden'}>
            <Suspense fallback={<p role="status">Loading downloads…</p>}>
              {view === 'files' ? (
                <FileDownloader />
              ) : (
                <MediaDownloader initialTool={mediaTool} selection={selection} />
              )}
            </Suspense>
          </Activity>
        ) : null
      )}
    </div>
  );
}
