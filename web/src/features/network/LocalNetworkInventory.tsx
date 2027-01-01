import { useMemo, useState } from 'react';
import type {
  LocalNetworkAdvertisement,
  LocalNetworkAdvertisements as NetworkAdvertisements,
} from '../../console/local-network';
import './local-inventory.css';
import type { LocalNetworkDiscovery, LocalNetworkInterface } from '../../console/local-network';
import {
  isAddressInLocalNetworkScope,
  type LocalNetworkDevice,
  localNetworkDevicesForInterface,
  type LocalNetworkInventory as NetworkInventory,
} from './local-network-inventory';

type BrowseDevice = Pick<LocalNetworkDevice, 'address' | 'mac' | 'hostname'> & {
  kind: 'self' | 'neighbor' | 'advertised' | 'routed';
};

function advertisedType(records: readonly LocalNetworkAdvertisement[]) {
  // These are device-provided names, not fingerprints. Never infer hardware from a MAC or port.
  for (const { hostname } of records) {
    const name = hostname.replace(/\.local\.?$/i, '');
    if (/(?:^|[-_. ])(?:ipad|tablet)\d*(?:$|[-_. ])/i.test(name))
      return `Possible tablet · advertised name ${hostname}`;
    if (/(?:^|[-_. ])(?:iphone|phone|pixel)\d*(?:$|[-_. ])/i.test(name))
      return `Possible phone · advertised name ${hostname}`;
    if (/(?:^|[-_. ])android(?:$|[-_. ])/i.test(name))
      return `Possible Android device · advertised name ${hostname}`;
  }
  if (records.some((r) => /^_ipps?\._tcp\./i.test(r.serviceType)))
    return 'Printer service · advertised via IPP';
  if (records.some((r) => /^_(airplay|googlecast)\._tcp\./i.test(r.serviceType)))
    return 'Media receiver service · advertised';
  if (records.some((r) => /^_workstation\._tcp\./i.test(r.serviceType)))
    return 'Workstation service · advertised';
  return '';
}

export function LocalNetworkInventory({
  inventory,
  network,
  result,
}: {
  inventory: NetworkInventory;
  network: LocalNetworkInterface;
  result: LocalNetworkDiscovery | null;
}) {
  const [filter, setFilter] = useState('');
  const all = useMemo(() => {
    const combined = new Map<string, BrowseDevice>(
      localNetworkDevicesForInterface(inventory, network).map((device) => [device.address, device])
    );
    const records = new Map<string, LocalNetworkAdvertisement[]>();
    for (const record of result?.advertisements?.records ?? []) {
      const items = records.get(record.address) ?? [];
      items.push(record);
      records.set(record.address, items);
      if (!combined.has(record.address))
        combined.set(record.address, {
          address: record.address,
          mac: '',
          hostname: record.hostname,
          kind: 'advertised',
        });
    }
    const replies = new Map(result?.hosts.map((host) => [host.address, host]));
    for (const address of replies.keys()) {
      // TCP follows the OS route. A reply alone cannot place an address on this interface.
      if (!combined.has(address))
        combined.set(address, {
          address,
          mac: '',
          hostname: '',
          kind: 'routed',
        });
    }
    return [...combined.values()].map((device) => {
      const advertisements = records.get(device.address) ?? [];
      const observed = replies.get(device.address);
      const gateway =
        inventory.defaultInterfaceIndex === network.index &&
        inventory.defaultGateway === device.address &&
        device.kind !== 'routed';
      const self = device.kind === 'self';
      const label = self
        ? device.hostname || 'This device'
        : gateway
          ? 'Gateway'
          : advertisements[0]?.hostname || device.hostname || device.address;
      const role = self
        ? 'This computer'
        : gateway
          ? 'Gateway · observed in the kernel route'
          : advertisedType(advertisements);
      const source = self
        ? 'This device'
        : device.kind === 'routed'
          ? 'TCP reply · OS route'
          : device.kind === 'neighbor'
            ? 'Cached neighbor'
            : 'Advertised via mDNS';
      const index = [
        label,
        role,
        source,
        device.address,
        device.mac,
        ...advertisements.flatMap((r) => [r.hostname, r.serviceType, r.instance]),
        ...(observed?.ports.map((p) => p.port) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return { ...device, label, role, source, advertisements, observed, index };
    });
  }, [inventory, network, result]);
  const [selectedAddress, setSelectedAddress] = useState(network.address);
  const [view, setView] = useState<'map' | 'list'>(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 640px)').matches
      ? 'list'
      : 'map'
  );
  const needle = filter.trim().toLowerCase();
  const cached = all.filter((device) => device.kind === 'neighbor').length;
  const matches = needle ? all.filter((device) => device.index.includes(needle)) : all;
  const devices = matches.filter((device) => device.kind !== 'routed');
  const routed = matches.filter((device) => device.kind === 'routed');
  const visible = view === 'map' ? devices.slice(0, 16) : devices;
  const selected =
    [...visible, ...routed].find((device) => device.address === selectedAddress) ??
    visible[0] ??
    routed[0];
  const observed = selected?.observed;
  const wasInScan =
    result && selected ? isAddressInLocalNetworkScope(selected.address, result.cidr) : false;
  const advertisements = selected?.advertisements ?? [];
  function card(device: (typeof all)[number]) {
    const active = device.address === selected?.address;
    return (
      <button
        type="button"
        key={device.address}
        className={`pp-local-inventory-device${active ? ' is-active' : ''}`}
        aria-pressed={active}
        onClick={() => setSelectedAddress(device.address)}
      >
        <strong>{device.label}</strong>
        {device.label !== device.address && <code>{device.address}</code>}
        <small>
          {device.role && `${device.role.split(' · ')[0]} · `}
          {device.source}
        </small>
      </button>
    );
  }

  return (
    <section className="pp-local-inventory" aria-label="Devices known to this computer">
      <header className="pp-local-inventory-heading">
        <div>
          <h2>Your network at a glance</h2>
          <p className="pp-scan-policy">
            {cached} cached {cached === 1 ? 'neighbor' : 'neighbors'} · read at{' '}
            <time dateTime={inventory.observedAt}>
              {new Date(inventory.observedAt).toLocaleTimeString()}
            </time>
            .
          </p>
        </div>
        <fieldset className="pp-local-inventory-view" aria-label="Device view">
          <button
            type="button"
            className="pp-button-secondary"
            aria-pressed={view === 'map'}
            onClick={() => setView('map')}
          >
            Map
          </button>
          <button
            type="button"
            className="pp-button-secondary"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            List
          </button>
        </fieldset>
      </header>
      <p className="pp-scan-policy">
        Cached addresses can be stale. Phones may sleep or hide their names. A name suggests a
        device type, but anyone can change it.
      </p>
      <label className="pp-device-filter">
        <input
          className="pp-input"
          type="search"
          aria-label="Filter devices"
          maxLength={128}
          placeholder="IP, name, phone, printer…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span aria-live="polite">
          {matches.length} of {all.length} {all.length === 1 ? 'address' : 'addresses'}
        </span>
      </label>
      {inventory.status !== 'available' ? (
        <p className="pp-scan-message" role="status">
          {inventory.status === 'unavailable'
            ? 'Neighbor cache unavailable.'
            : 'Partial local inventory.'}{' '}
          Scan for open services to gather fresh evidence.
        </p>
      ) : null}
      {!visible.length ? null : view === 'map' ? (
        <div className="pp-local-inventory-map">
          <svg
            viewBox={`0 0 800 ${130 + Math.ceil(visible.length / 4) * 100}`}
            aria-label={`Known addresses on ${network.name}`}
          >
            <title>{network.name}: local network membership</title>
            <g className="pp-local-map-network">
              <rect x="255" y="12" width="290" height="52" rx="12" />
              <text x="400" y="35" textAnchor="middle">
                {network.name}
              </text>
              <text x="400" y="53" textAnchor="middle">
                {network.interfaceCidr}
              </text>
            </g>
            {visible.map((device, index) => {
              const rowCount = Math.min(4, visible.length - Math.floor(index / 4) * 4);
              const x = (800 - rowCount * 200) / 2 + 100 + (index % 4) * 200;
              const y = 135 + Math.floor(index / 4) * 100;
              return (
                <g key={device.address}>
                  <path className="pp-local-map-link" d={`M400 64 V${y - 45} H${x} V${y - 25}`} />
                  <g
                    className={`pp-local-map-node${device.address === selected?.address ? ' is-active' : ''}`}
                  >
                    <rect x={x - 88} y={y - 25} width="176" height="60" rx="10" />
                    <text x={x} y={y - 2} textAnchor="middle">
                      {device.label.length > 18 ? `${device.label.slice(0, 17)}…` : device.label}
                    </text>
                    <text x={x} y={y + 17} textAnchor="middle">
                      {device.label === device.address ? device.source : device.address}
                    </text>
                    <foreignObject x={x - 88} y={y - 25} width="176" height="60">
                      <button
                        type="button"
                        className="pp-local-map-hit"
                        aria-label={`Inspect ${device.label} (${device.address})`}
                        aria-pressed={device.address === selected?.address}
                        onClick={() => setSelectedAddress(device.address)}
                      />
                    </foreignObject>
                  </g>
                </g>
              );
            })}
          </svg>
          {devices.length > 16 ? (
            <p className="pp-scan-policy">
              Showing 16 of {devices.length}. Filter or choose List for all addresses.
            </p>
          ) : null}
        </div>
      ) : (
        <section className="pp-local-inventory-list" aria-label="Known devices">
          {visible.map(card)}
        </section>
      )}
      {routed.length > 0 && (
        <>
          <h3>Replies via the OS route</h3>
          <p className="pp-scan-policy">
            These addresses answered a TCP check. The selected interface has no matching neighbor or
            advertisement. A VPN may carry the traffic.
          </p>
          <section className="pp-local-inventory-list" aria-label="Routed replies">
            {routed.map(card)}
          </section>
        </>
      )}
      {selected ? (
        <article
          className="pp-local-inventory-detail"
          aria-label={`Device details for ${selected.address}`}
        >
          <header>
            <div>
              <span className="pp-kicker">{selected.source}</span>
              <h3>{selected.label}</h3>
              {selected.label !== selected.address && <code>{selected.address}</code>}
            </div>
            <div className="pp-local-device-actions">
              <a
                className="pp-button"
                href={`#/network/ports?host=${encodeURIComponent(selected.address)}`}
              >
                Inspect ports
              </a>
              <a
                className="pp-button"
                href={`#/network/packets?mode=live&host=${encodeURIComponent(selected.address)}`}
              >
                Inspect traffic
              </a>
            </div>
          </header>
          <dl>
            <div>
              <dt>Device type</dt>
              <dd>{selected.role || 'Unknown · no device type reported'}</dd>
            </div>
            <div>
              <dt>Identity evidence</dt>
              <dd>
                {selected.kind === 'self'
                  ? 'Local interface and operating-system hostname'
                  : selected.kind === 'neighbor'
                    ? 'Operating-system IPv4 neighbor cache'
                    : selected.kind === 'advertised'
                      ? 'Device-provided mDNS/DNS-SD response'
                      : 'Positive TCP service response'}
                {selected.mac ? ` · MAC ${selected.mac}` : ''}
              </dd>
            </div>
            <div>
              <dt>Advertised name & services</dt>
              <dd>
                {advertisements.length ? (
                  <ul>
                    {advertisements.map((record) => (
                      <li key={`${record.serviceType}:${record.instance}:${record.port}`}>
                        <strong>{record.hostname}</strong> · {record.serviceType} · advertised{' '}
                        {record.serviceType.includes('._udp.') ? 'UDP' : 'TCP'} {record.port}
                        <details>
                          <summary>mDNS evidence</summary>
                          <p>{record.instance}</p>
                          {record.txt.map((text) => (
                            <code key={text}>{text} </code>
                          ))}
                          <p>
                            Device-provided advertisement; an open port has not been established by
                            this record.
                          </p>
                        </details>
                      </li>
                    ))}
                  </ul>
                ) : result?.advertisements ? (
                  'No complete mDNS service advertisement was received for this address during the query.'
                ) : (
                  'Scan network to ask devices for mDNS names and services. The neighbor cache alone contains no advertisements.'
                )}
              </dd>
            </div>
            <div>
              <dt>TCP evidence for this address</dt>
              <dd>
                {observed
                  ? `${observed.ports.map((port) => `TCP ${port.port}`).join(', ')} · observed through the operating-system route`
                  : wasInScan
                    ? `No open selected TCP ports were observed for this address in the ${result?.complete ? 'completed' : 'partial'} scan.${result?.complete ? '' : ' Some probes may not have completed.'}`
                    : 'Not checked. Choose Scan network or inspect this address.'}
              </dd>
            </div>
          </dl>
          <p className="pp-scan-policy">
            TCP probes use this computer’s routing table. On overlapping networks, matching
            addresses can refer to different devices. Traffic inspection sees packets visible to the
            capture interface on this computer. A switched or encrypted network does not expose
            every other device’s traffic.
          </p>
        </article>
      ) : (
        <p className="pp-empty-copy">
          {needle
            ? 'No matching addresses. Clear the filter to see all devices.'
            : 'No cached addresses were available for this network.'}
        </p>
      )}
      <details className="pp-capability-boundaries">
        <summary>About this inventory</summary>
        <ul>
          {inventory.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      </details>
      {result?.advertisements ? (
        <details className="pp-capability-boundaries">
          <summary>Advertisement collection · {result.advertisements.status}</summary>
          <ul>
            {result.advertisements.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

export function LocalNetworkAdvertisements({
  advertisements,
}: {
  advertisements: NetworkAdvertisements;
}) {
  return (
    <details className="pp-capability-boundaries">
      <summary>
        Advertised services · {advertisements.records.length} mDNS records · {advertisements.status}
      </summary>
      <p className="pp-scan-policy">
        These device-provided advertisements name services. They do not establish that the
        advertised ports are open.
      </p>
      <ul>
        {advertisements.records.map((record) => (
          <li key={`${record.address}:${record.instance}`}>
            <strong>{record.hostname}</strong> ({record.address}) · {record.serviceType} ·{' '}
            {record.serviceType.includes('._udp.') ? 'UDP' : 'TCP'} {record.port} ·{' '}
            {record.instance}
          </li>
        ))}
      </ul>
      <ul>
        {advertisements.warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </details>
  );
}
