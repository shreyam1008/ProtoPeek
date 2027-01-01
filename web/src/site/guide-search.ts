// Use the prerendered links as the search index. The browser and WebMCP
// use the same ranking without loading the authoring registry a second time.
const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

type Guide = {
  title: string;
  description: string;
  path: string;
  keywords: string[];
  extension?: string;
};

export function indexGuide<T extends Guide>(page: T) {
  return {
    ...page,
    titleWords: words(page.title),
    aliases: page.keywords.map((keyword) => words(keyword).join(' ')),
    keywordWords: words(page.keywords.join(' ')),
    details: words(page.description),
    tool: words(page.extension ?? '').join(' '),
  };
}

function indexGuides(list: HTMLElement) {
  return Array.from(list.querySelectorAll('li'), (item) => {
    const link = item.querySelector('a');
    const title = link?.querySelector('strong')?.textContent;
    const description = link?.querySelector('span')?.textContent;
    const path = link?.getAttribute('href');
    if (!title || !description || !path || !/^\/[a-z0-9-]+\//.test(path)) {
      throw new Error('Invalid guide search entry');
    }
    return indexGuide({
      item,
      title,
      description,
      path,
      extension: item.dataset.extension,
      keywords: [...(item.dataset.aliases?.split('|') ?? []), item.dataset.terms ?? ''],
    });
  });
}

const indexes = new WeakMap<HTMLElement, ReturnType<typeof indexGuides>>();

export function searchGuides(list: HTMLElement, query: string) {
  const guides = indexes.get(list) ?? indexGuides(list);
  indexes.set(list, guides);
  return rankGuides(guides, query);
}

export function rankGuides<T extends ReturnType<typeof indexGuide>>(guides: T[], query: string) {
  const terms = words(query.slice(0, 160)).slice(0, 12);
  if (!terms.length) return null;
  const phrase = terms.join(' ');
  return (
    guides
      .map((guide) => {
        if (guide.tool === phrase) return { guide, rank: 100 };
        if (terms.length > 1 && guide.aliases.includes(phrase)) return { guide, rank: 99 };
        const scores = terms.map<number>((term) => {
          if (guide.titleWords.includes(term)) return 8;
          if (guide.aliases.includes(term)) return 6;
          if (guide.titleWords.some((word) => word.startsWith(term))) return 5;
          if (guide.keywordWords.some((word) => word.startsWith(term))) return 3;
          return guide.details.some((word) => word.startsWith(term)) ? 1 : 0;
        });
        return { guide, rank: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) };
      })
      .filter(({ rank }) => rank > 0)
      // The directory groups tools differently from the homepage. For equally
      // relevant matches, put the built-in workflow before an optional tool.
      .sort(
        (a, b) =>
          b.rank - a.rank || Number(Boolean(a.guide.extension)) - Number(Boolean(b.guide.extension))
      )
      .map(({ guide }) => guide)
  );
}
