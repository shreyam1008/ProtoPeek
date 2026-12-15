import { useEffect, useRef } from 'react';
import type { CommunityExtension } from './community-catalog';
import { ManagedExtension } from './ManagedExtension';
import { PinExtension } from './PinExtension';
import { PageHeader } from './shell/PageHeader';
import './extension-details.css';

export function CommunityExtensionDetail({
  entry,
  pinned,
  onPin,
}: {
  entry: CommunityExtension;
  pinned: boolean;
  onPin: () => void;
}) {
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <article className="pp-extension-detail">
      <PageHeader>
        <div>
          <span className="pp-extension-level">Managed CLI companion</span>
          <h1 ref={heading} tabIndex={-1}>
            {entry.name}
          </h1>
          <p>{entry.description}</p>
        </div>
        <PinExtension name={entry.name} pinned={pinned} onPin={onPin} />
      </PageHeader>
      <ManagedExtension id={entry.id} name={entry.name} />
      <p>
        <a href={entry.source} target="_blank" rel="noreferrer">
          Project documentation
        </a>{' '}
        · {entry.license}
      </p>
    </article>
  );
}
