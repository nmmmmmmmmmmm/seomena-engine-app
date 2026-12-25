// Which page is read next, when a website has more pages than one check reads. Of 28 clinic websites in Amman 17 had more than the 40 pages of
// one check (recorded 24 and 25 Dec 2026). Read in the order of the sitemap, the check saw next to nothing of the second language on 6 of them,
// and on one 28 articles but none of the empty service pages that a person found at once. So the groups of pages take turns: every language on its
// own, its main pages most often, folders like /services/ next, articles and products less often, lists of articles least. Within a group the
// order stays: what the home page links to comes first.
const PART = /^\/(ar|en|fr|ru|tr|de|es|it|he|ku|fa|ur|zh)(?:[-_][a-z]{2})?(?=\/|$)/i;
const LISTS = /^(?:category|categories|tags?|authors?|archives?|topics?|label|search|feed|[\w-]+-(?:category|categories|tag)|تصنيف|التصنيف|التصنيفات|وسم|وسوم)$/i;
const SERIES = /^(?:blogs?|posts?|news|articles?|events?|videos?|gallery|galleries|portfolio|stories|cases?|case-stud(?:y|ies)|newsletters?|press|products?|shop|store|testimonials?|reviews?|مقالات|المقالات|مقال|مدونة|المدونة|مدونتنا|أخبار|الأخبار|اخبار|الاخبار|منتجات|المنتجات|فعاليات|(?:19|20)\d\d)$/i;
const nameOfFile = (file) => (file ? file.split(/[?#]/)[0].split('/').pop() : '');

/** The group of a page, and how often it gets a turn. file: the sitemap file that lists it (WordPress keeps pages, articles and categories in files of their own). */
export function groupOf(url, file = '') {
  let u; try { u = new URL(url); } catch { return { key: '-|pages', weight: 3 }; } let path = u.pathname; try { path = decodeURIComponent(path); } catch { /* stays as it is */ }
  const m = PART.exec(path); const part = (m ? m[1] : (/[?&](?:lang|language|locale|hl)=([a-z]{2})/i.exec(u.search) || [])[1] || '-').toLowerCase(); const often = ['-', 'ar', 'en'].includes(part) ? 1 : 0.5;
  const names = (m ? path.slice(m[0].length) : path).split('/').filter(Boolean); const above = names.slice(0, -1); const f = nameOfFile(file); const g = (key, weight) => ({ key: `${part}|${key}`, weight: weight * often });
  if (above.some((x) => LISTS.test(x)) || /(?:^|\/)page\/\d+\/?$/.test(path) || /(?:^|[-_])(?:cats?|categor\w*|tags?|authors?|taxonom\w*)(?:[-_.\d]|$)/i.test(f)) return g('lists', 0.5);
  const series = above.find((x) => SERIES.test(x)); if (series || /(?:^|[-_])(?:posts?|articles?|blogs?|news|products?|events?|videos?|stories|portfolio)(?:[-_.\d]|$)/i.test(f)) return g(`series ${series || 'articles'}`.toLowerCase(), 1);
  return above.length ? g(`folder ${above[0].toLowerCase()}`, 2) : g('pages', 3);
}

/**
 * The pages that wait. next() gives the page whose group has had the fewest turns for its weight; first: read before all others (the contact page).
 * turns: false reads them in the order in which they were found, as until engine 2.1: recordings made then hold the pages of that order.
 */
export function createTurns({ fileOf = () => '', turns = true } = {}) {
  const before = []; const groups = new Map(); let n = 0; let size = 0;
  return {
    get size() { return size; },
    add(url, first = false) { size++; if (first) { before.unshift(url); return; } const g = turns ? groupOf(url, fileOf(url)) : { key: 'all', weight: 1 }; if (!groups.has(g.key)) groups.set(g.key, { ...g, taken: 0, waiting: [] }); groups.get(g.key).waiting.push({ url, n: n++ }); },
    next() {
      if (!size) return null; size--; if (before.length) return before.shift(); let best = null; let least = Infinity;
      for (const g of groups.values()) { if (!g.waiting.length) continue; const turn = (g.taken + 1) / g.weight; if (turn < least - 1e-9 || (Math.abs(turn - least) <= 1e-9 && g.waiting[0].n < best.waiting[0].n)) { best = g; least = turn; } }
      best.taken++; return best.waiting.shift().url;
    },
    rest() { return [...before, ...[...groups.values()].flatMap((g) => g.waiting.map((w) => w.url))]; },
  };
}
