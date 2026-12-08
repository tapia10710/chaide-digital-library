// An empty filter means no decision yet; this label is an explicit choice.
export const UNCATEGORIZED_FILTER = 'Sin categoría';

const fold = (value: string) => value.trim().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function replacementCategoryFor(category?: string | null) {
  const name = category?.trim() || '';
  return !name || fold(name) === fold(UNCATEGORIZED_FILTER) ? UNCATEGORIZED_FILTER : name;
}

export function belongsToReplacementCategory(category: string | null | undefined, filter: string) {
  return Boolean(filter.trim()) && fold(replacementCategoryFor(category)) === fold(filter);
}

export type ReplaceableCatalog = { id: string; title: string; category?: string | null; pageCount?: number; visibility?: string; isActive?: boolean };

export function replacementCategoryOptions(names: string[], docs: ReplaceableCatalog[]) {
  const unique = new Map<string, string>();
  for (const name of [...names, ...docs.map(doc => doc.category)]) {
    const label = replacementCategoryFor(name);
    if (label !== UNCATEGORIZED_FILTER && !unique.has(fold(label))) unique.set(fold(label), label);
  }
  return [...unique.values(), UNCATEGORIZED_FILTER];
}

const searchText = (value: string) => fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const connectors = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'para', 'y']);
const genericWords = new Set(['catalogo', 'catalogos', 'ficha', 'fichas', 'lista', 'listas', 'precio', 'precios', 'producto', 'productos', 'chaide']);

// Bounded edit distance to a word or its prefix: insertion, deletion, substitution,
// or adjacent transposition. Only a narrow band can finish within the allowed cost.
function prefixDistance(query: string, word: string, limit: number): number {
  const n = query.length, m = Math.min(n + limit, word.length), over = limit + 1;
  if (m < n - limit) return over;
  let prev2 = new Uint8Array(m + 1), prev = new Uint8Array(m + 1), curr = new Uint8Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = Math.min(j, over);
  for (let i = 1; i <= n; i++) {
    const lo = Math.max(1, i - limit), hi = Math.min(m, i + limit);
    curr[0] = Math.min(i, over);
    if (lo > 1) curr[lo - 1] = over;
    if (hi < m) curr[hi + 1] = over;
    let best = curr[0];
    for (let j = lo; j <= hi; j++) {
      let cost = Math.min(over, prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (query[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && query[i - 1] === word[j - 2] && query[i - 2] === word[j - 1]) cost = Math.min(cost, prev2[j - 2] + 1);
      curr[j] = cost;
      best = Math.min(best, cost);
    }
    if (best > limit) return over;
    [prev2, prev, curr] = [prev, curr, prev2];
  }
  let result = over;
  for (let j = Math.max(1, n - limit); j <= m; j++) result = Math.min(result, prev[j]);
  return result;
}

function tokenScore(query: string, word: string) {
  if (word === query) return 100;
  // Prefixes of numbers allow typeahead, but a complete year must match exactly.
  if (word.startsWith(query) && !/^\d{4,}$/.test(query)) return 90;
  if (/\d/.test(query) || /\d/.test(word)) return 0;
  if (query.length >= 3 && word.includes(query)) return 80;
  if (query.length < 4 || query.length > 40) return 0;
  const limit = query.length >= 7 ? 2 : 1;
  const cost = prefixDistance(query, word, limit);
  return cost <= limit ? 70 - 12 * cost : 0;
}

/** Ranks only the title. Equal scores retain the caller's order (including duplicate titles). */
export function rankReplacementTitles<T extends ReplaceableCatalog>(documents: T[], query: string): T[] {
  const phrase = searchText(query);
  if (!phrase) return documents;
  const allTokens = [...new Set(phrase.split(' '))];
  const relevant = allTokens.filter(token => !connectors.has(token));
  const tokens = relevant.length ? relevant : allTokens;
  const numeric = tokens.filter(token => /\d/.test(token));
  const ranked: { doc: T; score: number }[] = [];
  for (const doc of documents) {
    const title = searchText(doc.title);
    if (!title) continue;
    const words = title.split(' ');
    if (numeric.some(token => !words.some(word => tokenScore(token, word) > 0))) continue;
    if (title === phrase || title.startsWith(phrase) || (phrase.length >= 3 && title.includes(phrase))) {
      const tier = title === phrase ? 4 : title.startsWith(phrase) ? 3 : 2;
      ranked.push({ doc, score: tier * 1000 + phrase.length / title.length });
      continue;
    }
    let missing = 0, total = 0, strong = 0, distinctive = false;
    for (const token of tokens) {
      let score = 0;
      for (const word of words) {
        score = Math.max(score, tokenScore(token, word));
        if (score === 100) break;
      }
      if (!score && ++missing > 1) break;
      if (score >= 80) {
        strong++;
        if (score >= 90 && token.length >= 5 && !genericWords.has(token) && !/\d/.test(token)) distinctive = true;
      }
      total += score;
    }
    // Allow one extra query word only when the remaining words are convincing.
    if (!total || missing > 1 || (missing && !(distinctive || strong >= 2))) continue;
    ranked.push({ doc, score: 1000 + total / tokens.length - missing * 30 });
  }
  return ranked.sort((a, b) => b.score - a.score).map(item => item.doc);
}
