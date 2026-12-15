import { Pin } from 'lucide-react';

export function PinExtension({
  name,
  pinned,
  onPin,
}: {
  name: string;
  pinned: boolean;
  onPin: () => void;
}) {
  const label = (pinned ? 'Unpin ' : 'Pin ') + name;
  return (
    <button
      type="button"
      className="pp-extension-pin"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      onClick={onPin}
    >
      <Pin aria-hidden="true" />
    </button>
  );
}
