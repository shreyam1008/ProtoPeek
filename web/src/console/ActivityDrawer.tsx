import { X } from 'lucide-react';
import { useRef } from 'react';
import OperationHistory from './OperationHistory';
import { useDialogFocus } from './use-dialog-focus';

export default function ActivityDrawer({ onClose }: { onClose: () => void }) {
  const drawer = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, drawer, close);
  return (
    <div className="pp-help-layer">
      <button
        type="button"
        tabIndex={-1}
        className="pp-help-backdrop"
        aria-label="Dismiss activity"
        onClick={onClose}
      />
      <aside
        ref={drawer}
        className="pp-help-drawer pp-activity-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Session activity"
      >
        <header>
          <div>
            <span>This tab</span>
            <h2>Session activity</h2>
          </div>
          <button ref={close} type="button" aria-label="Close activity" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        <OperationHistory drawer />
      </aside>
    </div>
  );
}
