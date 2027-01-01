import type { NetBirdPeer } from './netbird-api';
import type { TailPeer } from './tailnet-api';

// The installed clients return bare unicast IPs (including unmapped IPv4).
// Never let a hostname, scoped address, URL or connection endpoint stand in for one.
export function isPeerIP(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 45) return false;
  if (!value.includes(':')) {
    const octets = value.split('.');
    return (
      octets.length === 4 &&
      octets.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255) &&
      Number(octets[0]) > 0 &&
      Number(octets[0]) < 224 &&
      octets[0] !== '127' &&
      !value.startsWith('169.254.')
    );
  }
  if (/[^a-f\d:]/i.test(value)) return false;
  try {
    const address = new URL(`http://[${value}]/`).hostname.slice(1, -1);
    return (
      address !== '::' &&
      address !== '::1' &&
      !address.startsWith('::ffff:') &&
      !/^(fe[89ab].|ff..):/.test(address)
    );
  } catch {
    return false;
  }
}

export function tailPresence(peer: TailPeer) {
  return peer.online === true ? 'Online' : peer.online === false ? 'Offline' : 'Unknown';
}

export function peerRow<T extends TailPeer | NetBirdPeer>(peer: T) {
  const ips = [...new Set(peer.ips.filter(isPeerIP))];
  const name = peer.name || ips[0] || 'Unnamed peer';
  const tail = 'routes' in peer;
  const state = tail ? tailPresence(peer) : peer.state || 'Unknown';
  const connection = (tail ? peer.connection : peer.connectionType) || 'Not reported';
  const tags: string[] = [];
  if (tail) {
    if (peer.exitNode) tags.push('Current exit node');
    else if (peer.exitNodeOption) tags.push('Exit node option');
    if (peer.taildropAvailable) tags.push('Taildrop');
    if (peer.serviceDNS && ips.length) tags.push('MagicDNS');
    if (peer.routes.length) tags.push('Routes');
  } else if (peer.networks.length) tags.push('Networks');
  if (ips.some((ip) => ip.includes(':'))) tags.push('IPv6');
  const details = tail
    ? [peer.os, peer.dnsName, peer.endpoint, ...peer.routes]
    : [
        peer.ice.local,
        peer.ice.remote,
        peer.endpoints.local,
        peer.endpoints.remote,
        ...peer.networks,
      ];
  const search = [name, ...ips, state, connection, peer.relay, ...tags, ...details]
    .join(' ')
    .toLowerCase();
  return { peer, name, ips, state, connection, tags, search };
}
