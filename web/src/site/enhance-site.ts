import { searchGuides } from './guide-search';

function required<T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string) {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing site control: ${selector}`);
  return element;
}

export function enhanceSite(root: HTMLElement | null) {
  if (!root) return;
  const controller = new AbortController();
  const { signal } = controller;
  const nav = required(root, 'nav[aria-label="Primary"]');
  const menu = required<HTMLDetailsElement>(nav, 'details');
  nav.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector('summary')?.focus();
    },
    { signal }
  );
  nav.addEventListener(
    'click',
    (event) => {
      if (event.target instanceof Element && event.target.closest('a')) menu.open = false;
    },
    { signal }
  );

  const search = required<HTMLInputElement>(root, '#find-tool');
  const starts = required(root, '#guide-starts');
  const results = required(root, '#guide-results');
  const list = required(results, 'ul');
  const status = required(results, 'p');
  function updateResults() {
    const matches = searchGuides(list, search.value);
    starts.hidden = Boolean(matches);
    results.hidden = !matches;
    if (!matches) return;
    list.replaceChildren(...matches.map(({ item }) => item));
    status.textContent = matches.length
      ? `${matches.length} matching guide${matches.length === 1 ? '' : 's'}`
      : 'No matching guides. Try a protocol or tool name.';
  }
  search.addEventListener('input', updateResults, { signal });
  search.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing || results.hidden) return;
      if (event.key === 'Enter') list.querySelector('a')?.click();
      if (event.key === 'Escape') {
        search.value = '';
        updateResults();
      }
    },
    { signal }
  );
  if (search.value) updateResults();
  search.disabled = false;
  activateInstaller(root, signal);
  return () => controller.abort();
}

function activateInstaller(root: HTMLElement, signal: AbortSignal) {
  const platforms = [...root.querySelectorAll<HTMLButtonElement>('#install [data-command]')];
  const panel = required(root, '#install-command-panel');
  const command = required<HTMLInputElement>(panel, 'input');
  const copy = required(panel, 'button');
  const copyLabel = required(copy, 'span');
  const status = required(panel, '[role="status"]');
  const notes = panel.querySelectorAll<HTMLElement>('[data-note]');
  let revision = 0;
  let active = platforms[0];
  function feedback(state: 'idle' | 'copied' | 'manual') {
    const label = active.textContent;
    const copied = state === 'copied';
    copyLabel.textContent = copied ? 'Copied' : 'Copy command';
    copy.setAttribute('aria-label', copied ? `${label} command copied` : `Copy ${label} command`);
    status.textContent =
      state === 'manual'
        ? 'Clipboard unavailable. The command is selected; press Ctrl/Cmd+C to copy it.'
        : copied
          ? 'Command copied.'
          : '';
    status.classList.toggle('sr-only', copied);
    for (const note of notes)
      note.hidden = state === 'manual' || note.dataset.note !== active.dataset.platform;
  }
  function select(platform: HTMLButtonElement) {
    active = platform;
    revision++;
    for (const button of platforms) button.setAttribute('aria-pressed', String(button === active));
    command.value = active.dataset.command ?? '';
    command.setAttribute('aria-label', `${active.textContent} install command`);
    feedback('idle');
  }
  for (const button of platforms)
    button.addEventListener('click', () => select(button), { signal });
  select(
    platforms.find(
      (button) => button.dataset.platform === 'windows' && /^win/i.test(navigator.platform)
    ) ?? active
  );
  copy.addEventListener(
    'click',
    async () => {
      const request = ++revision;
      feedback('idle');
      try {
        await navigator.clipboard.writeText(command.value);
        if (request === revision && !signal.aborted) feedback('copied');
      } catch {
        if (request !== revision || signal.aborted) return;
        command.focus();
        command.select();
        feedback('manual');
      }
    },
    { signal }
  );
}
