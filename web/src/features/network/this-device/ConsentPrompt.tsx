import { ShieldCheck } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';

export function ConsentPrompt({
  title,
  children,
  onConfirm,
  onCancel,
  confirmLabel,
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel: string;
  disabled?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <section className="this-pc-consent" role="dialog" aria-modal="false" aria-label={title}>
      <header>
        <ShieldCheck aria-hidden="true" />
        <div>
          <h3 ref={headingRef} tabIndex={-1}>
            {title}
          </h3>
          <span>Nothing starts until you confirm.</span>
        </div>
      </header>
      <div className="this-pc-consent-copy">{children}</div>
      <footer>
        <button type="button" className="this-pc-button is-quiet" onClick={onCancel}>
          Not now
        </button>
        <button type="button" className="this-pc-button" disabled={disabled} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </footer>
    </section>
  );
}
