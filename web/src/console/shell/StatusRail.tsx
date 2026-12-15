import { Link } from '@tanstack/react-router';

export function StatusRail({ currentLabel }: { currentLabel: string }) {
  const version = document.querySelector<HTMLMetaElement>(
    'meta[name="protopeek-version"]'
  )?.content;
  return (
    <section className="pp-status-rail" aria-label="Workbench status">
      <span>
        <b>View</b> {currentLabel}
      </span>
      <Link
        className="pp-status-rail-local"
        to="/updates"
        preload={false}
        title="Updates and changelog"
      >
        ProtoPeek {version || 'dev'} · Updates
      </Link>
    </section>
  );
}
