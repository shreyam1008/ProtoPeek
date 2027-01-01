import { ArrowRight, CircleHelp, Computer, Globe, Router } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  formatMilliseconds,
  type PathHopRow,
  type PathTrace,
  pathRegionDictionary,
} from './network-path';
import './network-path-map.css';
import { GraphButton } from './GraphButton';

export default function NetworkPathMap({ trace, rows }: { trace: PathTrace; rows: PathHopRow[] }) {
  const [selected, setSelected] = useState<number>();
  const sequence = useRef<HTMLOListElement>(null);
  const route = trace.route.status === 'ok' ? trace.route : null;
  const medians = rows.flatMap((row) => row.responderRTTs.map(({ rtt }) => rtt.median));
  const greatestRTT = Math.max(0, ...medians);
  const labels = new Map(
    trace.attribution?.entries.filter((e) => e.status === 'observed').map((e) => [e.ip, e])
  );
  return (
    <section className="pp-measured-path-map" aria-label="Measured hop map">
      <header>
        <div>
          <h3>Route to {trace.resolution.input}</h3>
          <p>Replies in hop order · round trips from the ProtoPeek host</p>
        </div>
        <span>{trace.reached ? 'Destination reached' : 'Partial route'}</span>
      </header>
      <fieldset className="pp-rtt-chart">
        <legend>
          Median RTT by hop ·{' '}
          {medians.length ? `peak ${formatMilliseconds(greatestRTT)}` : 'no timed replies'}
        </legend>
        <div>
          {rows.map((row, index) => {
            const title = `Hop ${row.ttl} · ${row.responderRTTs.map((v) => `${v.responder} ${formatMilliseconds(v.rtt.median)}`).join(', ') || 'No timed reply'}`;
            return (
              <button
                key={row.ttl}
                type="button"
                aria-pressed={selected === row.ttl}
                title={title}
                aria-label={title}
                onClick={() => {
                  setSelected(row.ttl);
                  sequence.current?.children[index + 1]?.scrollIntoView?.({
                    block: 'nearest',
                    inline: 'center',
                  });
                }}
              >
                <span>
                  {row.responderRTTs.length
                    ? row.responderRTTs.map(({ responder, rtt }) => (
                        <i
                          key={responder}
                          style={{
                            height: `${greatestRTT ? (rtt.median / greatestRTT) * 100 : 0}%`,
                          }}
                        />
                      ))
                    : '–'}
                </span>
                {row.ttl}
              </button>
            );
          })}
        </div>
      </fieldset>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: The hop sequence scrolls horizontally. */}
      <ol ref={sequence} tabIndex={0} aria-label="Measured hop sequence">
        <li className="is-source">
          <Computer aria-hidden="true" />
          <strong>This machine</strong>
          <code>{route?.sourceIp || 'Source address unavailable'}</code>
          <small>{route?.interfaceName || 'Interface not reported'}</small>
        </li>
        {rows.map((row) => (
          <li key={row.ttl} className={`is-${row.state}`} aria-current={selected === row.ttl}>
            <ArrowRight className="pp-map-connector" aria-hidden="true" />
            {trace.reached && row.responders.includes(trace.resolution.pinnedAddress) ? (
              <Globe aria-hidden="true" />
            ) : (
              <Router aria-hidden="true" />
            )}
            <strong>Hop {row.ttl}</strong>
            {row.responders.length ? (
              row.responders.map((address) => {
                const label = labels.get(address);
                const measurement = row.responderRTTs.find((value) => value.responder === address);
                return (
                  <div className="pp-map-responder" key={address}>
                    <code>{address}</code>
                    {label ? (
                      <small>
                        {[
                          label.asn ? `AS${label.asn}` : '',
                          label.isp || label.organization,
                          label.city || label.region,
                          label.country,
                        ]
                          .filter(Boolean)
                          .join(' · ')}{' '}
                        · approximate
                      </small>
                    ) : null}
                    {measurement ? (
                      <span>{formatMilliseconds(measurement.rtt.median)} RTT</span>
                    ) : (
                      <span>No timed reply</span>
                    )}
                  </div>
                );
              })
            ) : (
              <>
                <span>{row.samples.length ? 'No reply' : 'No samples'}</span>
                <small>May still forward traffic</small>
              </>
            )}
          </li>
        ))}
        {!trace.reached ? (
          <li className="is-unconfirmed">
            <ArrowRight className="pp-map-connector" aria-hidden="true" />
            <Globe aria-hidden="true" />
            <strong>Destination unconfirmed</strong>
            <code>{trace.resolution.pinnedAddress}</code>
            <small>{trace.termination}</small>
          </li>
        ) : null}
      </ol>
      <p className="pp-map-limitation">
        Select a hop to see its replies. Each bar is one responder’s round trip from this machine. A
        dash means no timed reply. Locations are approximate. The return route is unknown.
      </p>
    </section>
  );
}

export function PathEvidenceNotes({ trace }: { trace: PathTrace }) {
  const [expanded, setExpanded] = useState(false);
  const raw = expanded ? JSON.stringify(trace, null, 2) : '';
  return (
    <>
      <div className="pp-path-truth">
        {trace.warnings.map((warning) => (
          <p key={warning}>{warning}</p>
        ))}
      </div>
      <details className="pp-path-dictionary">
        <summary>
          <CircleHelp aria-hidden="true" /> How to read hops and region labels
        </summary>
        <div>
          <p>
            <strong>RTT</strong> is the round trip from this ProtoPeek process to a responder. A
            difference between adjacent RTTs is not measured link latency.
          </p>
          <p>
            <strong>Timeout</strong> means no matching reply arrived in the probe window. The device
            may still forward traffic.
          </p>
          <p>
            <strong>Multiple responders</strong> at one TTL can be real load balancing (ECMP), not a
            parsing error.
          </p>
          <dl>
            {Object.entries(pathRegionDictionary).map(([code, entry]) => (
              <div key={code}>
                <dt>{code}</dt>
                <dd>
                  {entry.label} · {entry.caveat}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </details>
      <details className="pp-path-raw" onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>Raw normalized evidence</summary>
        {expanded && (
          <>
            <GraphButton name="Network path" source={raw} />
            <pre>{raw}</pre>
          </>
        )}
      </details>
    </>
  );
}
