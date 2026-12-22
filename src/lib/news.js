// The news to show now, newest first. Times are compared as moments, because scanned news is stamped in UTC and
// the built-in items in camp time. Built-in items dated in the future are held back until then.
export function currentNews(extra = [], builtIn = [], now = Date.now()) {
  const at = (x) => Date.parse(x.t) || 0;
  return [...extra, ...builtIn.filter((x) => at(x) <= now)].sort((x, y) => at(y) - at(x));
}
