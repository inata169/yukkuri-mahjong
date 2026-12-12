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

// Rank against all legal tile types, so replacing a column doesn't change
// the assessment of the other tiles. Equal teacher scores share a rank.
export function compareRatings(cuts, options, risks) {
  const low = risks && Math.min(...risks);
  const high = risks && Math.max(...risks);
  function riskLabel(risk) {
    if (risk == null) return "—";
    if (risk === 0) return "通る";
    if (low === high) return "同じ";
    if (risk === low) return "低め";
    if (risk === high) return "高め";
    return "中間";
  }
  return options.map((cut) => {
    const risk = risks?.[cuts.findIndex((c) => kind(c.p) === kind(cut.p))];
    const rank = 1 + cuts.filter((c) => c.score > cut.score).length;
    return { rank, danger: riskLabel(risk) };
  });
}

export function togglePick(options, selected, key) {
  const list = options.map((c) => kind(c.p));
  const locked = selected && kind(selected);
  if (key === locked) return list;
  if (list.includes(key))
    return list.length === 1 ? list : list.filter((x) => x !== key);
  if (list.length === 3) list.splice(list[2] === locked ? 1 : 2, 1);
  return [...list, key];
}
