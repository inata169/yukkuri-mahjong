// Keep red and plain fives distinct. Hand and draw copies share one card.
export const kind = (p) => p.slice(0, 2);
export function uniqueCuts(ranked) {
  const seen = new Set();
  return ranked.filter(({ p }) => {
    if (seen.has(kind(p))) return false;
    seen.add(kind(p));
    return true;
  });
}
export function suggestedCuts(cuts) {
  return cuts.filter((c, i) => i < 3 || c.score === cuts[0].score);
}
export function comparisonCuts(cuts, selected, picks) {
  const choices = (picks ?? cuts.slice(0, 3).map((c) => kind(c.p)))
    .map((k) => cuts.find((c) => kind(c.p) === k))
    .filter(Boolean);
  if (selected) {
    const cut = cuts.find((c) => kind(c.p) === kind(selected));
    if (cut) {
      const i = choices.findIndex((c) => kind(c.p) === kind(selected));
      choices[i < 0 ? Math.min(choices.length, 2) : i] = {
        ...cut,
        p: selected,
      };
    }
  }
  return choices;
}
