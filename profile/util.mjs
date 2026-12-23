// Pure helpers, covered by check.mjs.

/** Longest and current streak. An empty last day (today) does not break the current one. */
export function streaks(days) {
  let longest = { length: 0, start: 0 };
  let run = 0;
  days.forEach((d, i) => {
    run = d.count > 0 ? run + 1 : 0;
    if (run > longest.length) longest = { length: run, start: i - run + 1 };
  });
  let end = days.length - 1;
  if (days[end]?.count === 0) end--;
  let start = end;
  while (start >= 0 && days[start].count > 0) start--;
  const span = (from, length) => ({
    length, from, start: days[from]?.date, end: days[from + length - 1]?.date,
  });
  return { longest: span(longest.start, longest.length), current: span(start + 1, end - start) };
}

/** Top 5 languages plus "Other", as whole percentages that add up to 100. */
export function percentages(languages) {
  const total = languages.reduce((s, l) => s + l.size, 0);
  if (!total) return [];
  const sorted = [...languages].sort((a, b) => b.size - a.size);
  const list = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((s, l) => s + l.size, 0);
  if (rest) list.push({ name: 'Other', color: null, size: rest });
  const out = list.map((l) => ({ ...l, exact: (l.size / total) * 100 }));
  for (const l of out) l.percent = Math.floor(l.exact);
  const missing = 100 - out.reduce((s, l) => s + l.percent, 0);
  [...out].sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, missing).forEach((l) => l.percent++);
  return out;
}
