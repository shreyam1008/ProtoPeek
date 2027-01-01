import { indexGuide, rankGuides } from './guide-search';

// Keep the grouped links intact for bookmarks, no-JS reading and clearing a search.
export function enableGuideSearch(hub: HTMLElement) {
  const field = hub.querySelector<HTMLInputElement>('#guide-query');
  const search = hub.querySelector<HTMLElement>('.pp-guide-search');
  const results = hub.querySelector<HTMLElement>('#guide-matches');
  const status = hub.querySelector<HTMLElement>('#guide-count');
  const clear = hub.querySelector<HTMLButtonElement>('.pp-guide-search button');
  const directory = hub.querySelector<HTMLElement>('.pp-doc-main');
  if (!field || !search || !results || !status || !clear || !directory) return;
  const guides = Array.from(directory.querySelectorAll<HTMLAnchorElement>('.pp-guide-row'), (row) =>
    indexGuide({
      row,
      path: row.pathname,
      title: row.querySelector('strong')?.textContent ?? '',
      description: row.querySelector('small')?.textContent ?? '',
      extension: row.dataset.extension,
      keywords: row.dataset.keywords?.split('|') ?? [],
    })
  );

  const update = () => {
    const matches = rankGuides(guides, field.value);
    directory.hidden = Boolean(matches);
    results.hidden = !matches?.length;
    clear.disabled = !field.value;
    results.replaceChildren();
    if (!matches) {
      status.textContent = `${guides.length} guides`;
      return;
    }
    status.textContent = matches.length
      ? `${matches.length} matching guide${matches.length === 1 ? '' : 's'}`
      : 'No matching guides. Try a protocol or tool name.';
    for (const [index, { row }] of matches.entries()) {
      const copy = row.cloneNode(true) as HTMLElement;
      const number = copy.querySelector('.pp-guide-index');
      if (number) number.textContent = String(index + 1).padStart(2, '0');
      results.append(copy);
    }
  };
  const reset = () => {
    field.value = '';
    update();
    field.focus();
  };
  field.addEventListener('input', update);
  field.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') reset();
    if (event.key === 'Enter') results.querySelector('a')?.click();
  });
  clear.addEventListener('click', reset);
  search.hidden = false;
  update();
}

const hub = document.querySelector<HTMLElement>('.pp-guide-hub');
if (hub) enableGuideSearch(hub);
