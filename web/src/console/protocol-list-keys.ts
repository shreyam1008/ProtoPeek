import type { KeyboardEvent } from 'react';

/** Move among the visible rows only. A live append must never move focus. */
export function navigateEvidenceRows(event: KeyboardEvent<HTMLElement>) {
  if (
    !(event.target instanceof HTMLButtonElement) ||
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)
  )
    return;
  const rows = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-evidence-row]')
  );
  const index = rows.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? rows[0]
      : event.key === 'End'
        ? rows.at(-1)
        : rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
  if (next) {
    next.focus();
    next.click();
  }
}
