// Use the prerendered links as the search index. The browser and WebMCP
// use the same ranking without loading the authoring registry a second time.
const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function indexGuides(list: HTMLElement) {
  return Array.from(list.querySelectorAll('li'), (item) => {
    const link = item.querySelector('a');
    const title = link?.querySelector('strong')?.textContent;
    const description = link?.querySelector('span')?.textContent;
    const path = link?.getAttribute('href');
    if (!title || !description || !path || !/^\/[a-z0-9-]+\//.test(path)) {
      throw new Error('Invalid guide search entry');
    }
    const aliases = item.dataset.aliases?.toLowerCase().split('|') ?? [];
    return {
      item,
      title,
      description,
      path,
      titleWords: words(title),
      aliases,
      keywords: words(`${aliases.join(' ')} ${item.dataset.terms ?? ''}`),
      details: words(description),
    };
  });
}

const indexes = new WeakMap<HTMLElement, ReturnType<typeof indexGuides>>();

export function searchGuides(list: HTMLElement, query: string) {
  const terms = words(query.slice(0, 160)).slice(0, 12);
  if (!terms.length) return null;
  const guides = indexes.get(list) ?? indexGuides(list);
  indexes.set(list, guides);
  return guides
    .map((guide) => {
      const scores = terms.map<number>((term) => {
        if (guide.titleWords.includes(term)) return 8;
        if (guide.aliases.includes(term)) return 6;
        if (guide.titleWords.some((word) => word.startsWith(term))) return 5;
        if (guide.keywords.some((word) => word.startsWith(term))) return 3;
        return guide.details.some((word) => word.startsWith(term)) ? 1 : 0;
      });
      return { guide, rank: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) };
    })
    .filter(({ rank }) => rank > 0)
    .sort((a, b) => b.rank - a.rank)
    .map(({ guide }) => guide);
}
