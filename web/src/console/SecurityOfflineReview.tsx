import { useId, useRef, useState } from 'react';
import { GraphButton } from './GraphButton';
import { SecurityEvidenceChecks } from './SecurityEvidenceChecks';
import {
  type OfflineReview,
  type OfflineSource,
  offlineByteLimit,
  reviewWebsiteInput,
} from './security-offline';

export default function SecurityOfflineReview() {
  const [source, setSource] = useState<OfflineSource>('headers');
  const group = useId();
  return (
    <section className="pp-security-website pp-security-offline" aria-labelledby={`${group}-title`}>
      <header>
        <div>
          <h2 id={`${group}-title`}>Review your site offline</h2>
          <p>
            ProtoPeek never sends or saves your input. Switching sources or leaving Offline review
            clears the input and results.
          </p>
        </div>
        <span>Browser only · 32 KiB max</span>
      </header>
      <fieldset>
        <legend>Source</legend>
        <label>
          <input
            type="radio"
            name={group}
            checked={source === 'headers'}
            onChange={() => setSource('headers')}
          />
          Response headers
        </label>
        <label>
          <input
            type="radio"
            name={group}
            checked={source === 'manifest'}
            onChange={() => setSource('manifest')}
          />
          package.json
        </label>
      </fieldset>
      <OfflineInput key={source} source={source} />
    </section>
  );
}

function OfflineInput({ source }: { source: OfflineSource }) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [hasInput, setHasInput] = useState(false);
  const [result, setResult] = useState<OfflineReview | null>(null);
  const headers = source === 'headers';

  function clear() {
    if (input.current) {
      input.current.value = '';
      input.current.focus();
    }
    setHasInput(false);
    setResult(null);
  }

  return (
    <>
      <label htmlFor={id}>
        {headers ? 'Sanitized response headers' : 'Sanitized package.json'}
      </label>
      <p id={`${id}-help`}>
        {headers
          ? 'Paste one response from your browser’s Network panel, one Name: value per line. Remove cookies, tokens and private URLs. Only browser policies are reviewed.'
          : 'Paste the dependency sections of your own package.json as a JSON object. Remove private names, credentials and scripts.'}
      </p>
      {/* One extra character makes an oversized paste fail validation instead of reviewing a prefix. */}
      <textarea
        id={id}
        ref={input}
        rows={6}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        translate="no"
        maxLength={offlineByteLimit + 1}
        placeholder={
          headers
            ? 'Content-Type: text/html\nX-Content-Type-Options: nosniff'
            : '{"dependencies": {"react": "^19.0.0"}}'
        }
        aria-describedby={`${id}-help`}
        aria-invalid={result?.kind === 'error'}
        onChange={(event) => {
          setHasInput(Boolean(event.currentTarget.value));
          setResult(null);
        }}
      />
      <div className="pp-website-next-actions">
        <button
          type="button"
          disabled={!hasInput}
          onClick={() => setResult(reviewWebsiteInput(source, input.current?.value ?? ''))}
        >
          {headers ? 'Review headers' : 'Review package.json'}
        </button>
        {!headers && hasInput && (
          <GraphButton name="package.json" source={() => input.current?.value ?? ''} />
        )}
        <button type="button" disabled={!hasInput} onClick={clear}>
          Clear
        </button>
      </div>
      {result?.kind === 'error' ? (
        <p className="pp-security-message is-error" role="alert">
          {result.message}
        </p>
      ) : null}
      {result?.kind === 'headers' ? <SecurityEvidenceChecks checks={result.checks} pasted /> : null}
      {result?.kind === 'manifest' ? (
        <section className="pp-website-technologies" aria-label="Declared stack">
          <h3>Declared stack</h3>
          <p role="status">
            {result.total
              ? `${result.declarations.length} of ${result.total} direct ${result.total === 1 ? 'declaration' : 'declarations'} matched a known package role.`
              : 'The supplied dependency sections are empty.'}
          </p>
          <p>
            Only recognized names and simple version requests are shown. Compare your lockfile and
            deployment records to confirm what’s installed or deployed.
          </p>
          {result.declarations.length ? (
            <dl>
              {result.declarations.map(({ group, name, role, range }) => (
                <div key={`${group}:${name}`}>
                  <dt>{group}</dt>
                  <dd>
                    <strong>{role}</strong>
                    <code>
                      {name} · {range ?? 'specifier hidden'}
                    </code>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
