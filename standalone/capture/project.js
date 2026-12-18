// Shared by the DevTools panel and workbench. Never spread a source object:
// even a "sanitized" HAR can include private URLs, headers or body text.
export function project(record) {
  const request = record?.request;
  const raw = request ? request.url : record?.origin;
  const method = request ? request.method : record?.method;
  const status = request ? record.response?.status : record?.status;
  if (typeof raw !== 'string' || typeof method !== 'string' || !/^[A-Z-]{1,24}$/.test(method) ||
      !Number.isInteger(status) || (status !== 0 && (status < 100 || status > 599))) return;
  let url;
  try { url = new URL(raw); } catch { return; }
  if (!['http:', 'https:'].includes(url.protocol) || url.origin.length > 270) return;
  const entry = { origin: url.origin, method, status };
  const sent = request ? request.bodySize : record.sent;
  const received = request ? record.response.bodySize : record.received;
  const ms = request ? record.time : record.ms;
  if (Number.isSafeInteger(sent) && sent >= 0 && sent <= 2 ** 42) entry.sent = sent;
  if (Number.isSafeInteger(received) && received >= 0 && received <= 2 ** 42) entry.received = received;
  if (Number.isFinite(ms) && ms >= 0 && ms <= 86400000) entry.ms = ms;
  return entry;
}
