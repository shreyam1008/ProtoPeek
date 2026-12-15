import { useLocation, useSearch } from '@tanstack/react-router';
import { FileDownloader } from './FileDownloader';
import { FilesNavigation } from './FilesNavigation';

export function Downloader() {
  const { mediaTool } = useSearch({ from: '/downloader' });
  const { openMedia, mediaInvocation } = useLocation({ select: ({ state }) => state });
  const tool = mediaTool ?? (openMedia ? 'native-go' : undefined);
  return (
    <div className="pp-files">
      <FilesNavigation />
      <FileDownloader initialTool={tool} selection={`${tool}:${!!mediaInvocation}`} />
    </div>
  );
}
