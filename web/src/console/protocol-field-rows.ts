import { type KeyboardEvent, useRef } from 'react';
import type { MetadataEntry } from '@/shared/types';

/** Query parameters, HTTP headers and gRPC metadata have the same two-input editing order. */
export function useFieldRows(entries: MetadataEntry[], onAdd: () => void) {
  const rows = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  function focus(index: number, value = false) {
    const before = document.activeElement;
    requestAnimationFrame(() => {
      if (document.activeElement !== before && document.activeElement !== document.body) return;
      const input = rows.current?.querySelectorAll('input')[index * 2 + Number(value)];
      (input ?? addButton.current)?.focus();
      if (input && value) input.setSelectionRange(input.value.length, input.value.length);
    });
  }
  function add() {
    onAdd();
    focus(entries.length);
  }
  function advance(event: KeyboardEvent<HTMLInputElement>, index: number, value = false) {
    if (
      event.key !== 'Enter' ||
      event.nativeEvent.isComposing ||
      event.defaultPrevented ||
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (!value) focus(index, true);
    else if (index + 1 < entries.length) focus(index + 1);
    else if (entries[index].name.trim()) add();
  }
  return { rows, addButton, add, focus, advance };
}
