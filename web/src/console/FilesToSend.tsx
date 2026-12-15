import { useLocation, useNavigate } from '@tanstack/react-router';
import { Send, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import './files-to-send.css';

declare module '@tanstack/history' {
  interface HistoryState {
    fileSelection?: string;
  }
}

// Only an opaque, single-use key enters history. Browser File references stay
// in this tab, expire if navigation fails, and are never read by the downloader.
type Picked = { id: string; file: File };
let pending: { key: string; files: Picked[] } | undefined;

export function useFilesToSend() {
  const key = useLocation({ select: ({ state }) => state.fileSelection });
  const selection = useState(() => (pending && key === pending.key ? pending.files : []));
  useEffect(() => {
    if (pending?.key === key) pending = undefined;
  }, [key]);
  return selection;
}

export function formatBytes(value: number) {
  if (value < 1024) return `${Math.round(value)} B`;
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / 1024 ** index;
  return `${amount.toFixed(amount >= 100 ? 0 : 1)} ${units[index]}`;
}

export function SelectedFiles({
  files,
  disabled,
  onChange,
}: {
  files: Picked[];
  disabled: boolean;
  onChange: (files: Picked[]) => void;
}) {
  if (!files.length) return null;
  return (
    <>
      <ul className="pp-share-file-list" aria-label="Files to send">
        {files.map(({ id, file }) => (
          <li key={id}>
            <span>{file.name}</span>
            <small>{formatBytes(file.size)}</small>
            <button
              type="button"
              aria-label={`Remove ${file.name}`}
              disabled={disabled}
              onClick={() => onChange(files.filter((item) => item.id !== id))}
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      <small>
        {files.length} selected · {formatBytes(files.reduce((sum, { file }) => sum + file.size, 0))}{' '}
        total
      </small>
    </>
  );
}

export function PickForTransfer({ multiple = false }: { multiple?: boolean }) {
  const navigate = useNavigate();
  return (
    <FilePicker
      multiple={multiple}
      onPick={(files) => {
        const key = crypto.randomUUID();
        pending = { key, files };
        setTimeout(() => {
          if (pending?.key === key) pending = undefined;
        }, 30_000);
        void navigate({ to: '/files/local', state: { fileSelection: key } });
      }}
    />
  );
}

export function FilePicker({
  onPick,
  multiple = true,
  local,
  disabled,
  count = 0,
}: {
  onPick: (files: Picked[]) => void;
  multiple?: boolean;
  local?: boolean;
  disabled?: boolean;
  count?: number;
}) {
  const [error, setError] = useState('');
  const label = local ? undefined : `Share · Choose file${multiple ? 's' : ''} for local transfer…`;
  useEffect(() => {
    if (count < 32) setError('');
  }, [count]);
  function pick(files: FileList | null) {
    if (!files?.length || disabled) return;
    if (count + files.length > 32) {
      setError('Choose up to 32 files at a time.');
      return;
    }
    setError('');
    onPick(Array.from(files, (file) => ({ id: crypto.randomUUID(), file })));
  }
  return (
    <>
      <label
        className={local ? `pp-share-drop${count ? ' has-files' : ''}` : 'pp-pick-to-send'}
        title={label}
        onDragOver={local ? (event) => event.preventDefault() : undefined}
        onDrop={
          local
            ? (event) => {
                event.preventDefault();
                pick(event.dataTransfer.files);
              }
            : undefined
        }
      >
        {local ? (
          <>
            <Upload size={25} aria-hidden="true" />
            <strong>{count ? 'Add more files' : 'Select files to send'}</strong>
            {!count && <small>or drop up to 32 files here</small>}
          </>
        ) : (
          <>
            <Send size={14} aria-hidden="true" /> Share
          </>
        )}
        <input
          type="file"
          aria-label={label}
          multiple={multiple}
          disabled={disabled}
          onChange={(event) => {
            pick(event.target.files);
            event.target.value = '';
          }}
        />
      </label>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
