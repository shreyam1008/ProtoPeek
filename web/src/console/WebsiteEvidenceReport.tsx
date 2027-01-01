import { Copy, Download } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { GraphButton } from './GraphButton';
import { SecurityEvidenceChecks } from './SecurityEvidenceChecks';
import type { WebsiteObservationResult } from './security-api';
import { analyzeWebsiteObservation, websiteEvidenceLimitation } from './website-evidence';

type EvidenceCopyState = 'idle' | 'copied' | 'unavailable' | 'failed';

const evidenceCopyMessages: Record<EvidenceCopyState, string> = {
  idle: 'JSON includes the observation, request boundary, and derived labels.',
  copied: 'JSON evidence report copied.',
  unavailable: 'Clipboard access is unavailable in this browser.',
  failed: 'Report could not be copied. Allow clipboard access and retry.',
};

export default function WebsiteEvidenceReport({ result }: { result: WebsiteObservationResult }) {
  const titleID = useId();
  const limitationID = useId();
  const [copyState, setCopyState] = useState<EvidenceCopyState>('idle');
  const report = useMemo(() => analyzeWebsiteObservation(result), [result]);
  const reportJSON = useMemo(() => `${JSON.stringify(report, null, 2)}\n`, [report]);

  async function copyReport() {
    const clipboard = navigator.clipboard;
    if (!clipboard?.writeText) {
      setCopyState('unavailable');
      return;
    }
    try {
      await clipboard.writeText(reportJSON);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  function downloadReport() {
    const url = URL.createObjectURL(new Blob([reportJSON], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'protopeek-website-report.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="pp-security-evidence-report" aria-labelledby={titleID}>
      <header>
        <div>
          <span>Local analysis · no added request</span>
          <h3 id={titleID}>HEAD evidence report</h3>
        </div>
        <button
          type="button"
          className="pp-security-copy-report"
          aria-describedby={limitationID}
          onClick={() => void copyReport()}
        >
          <Copy aria-hidden="true" /> Copy JSON report
        </button>
        <GraphButton
          name="Website report"
          className="pp-security-copy-report"
          source={reportJSON}
        />
        <button type="button" className="pp-security-copy-report" onClick={downloadReport}>
          <Download aria-hidden="true" /> Save JSON report
        </button>
      </header>

      <p id={limitationID} className="pp-security-evidence-limit">
        {websiteEvidenceLimitation}
      </p>

      <SecurityEvidenceChecks checks={report.checks} />

      <section className="pp-website-technologies" aria-label="Advertised technology">
        <h4>Advertised technology</h4>
        <p>
          Headers may describe a proxy rather than your application. To understand your own project,
          choose Offline review → package.json.
        </p>
        {report.technologyHints.length ? (
          <dl>
            {report.technologyHints.map((hint) => (
              <div key={`${hint.source}:${hint.advertised}`}>
                <dt>{hint.category}</dt>
                <dd>
                  <strong>{hint.name}</strong>
                  <small>
                    Advertised by <code>{hint.source}</code>
                  </small>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>No technology was advertised. The application stack is unknown.</p>
        )}
      </section>

      <p
        className={`pp-security-copy-state${
          copyState === 'failed' || copyState === 'unavailable' ? ' is-error' : ''
        }`}
        role={
          copyState === 'idle'
            ? undefined
            : copyState === 'failed' || copyState === 'unavailable'
              ? 'alert'
              : 'status'
        }
        aria-live={copyState === 'idle' ? undefined : 'polite'}
      >
        {evidenceCopyMessages[copyState]}
      </p>
    </section>
  );
}
