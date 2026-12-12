/** Keep the protocol clients and descriptor parsers out of the Home bundle. */
export async function fetchLaunchTarget(signal: AbortSignal) {
  const response = await fetch(new URL('api/bootstrap?view=home', window.location.href).href, {
    signal,
    credentials: 'same-origin',
  });
  if (!response.ok) return;
  const { initialScanTarget } = await response.json();
  if (typeof initialScanTarget === 'string') return initialScanTarget;
}
