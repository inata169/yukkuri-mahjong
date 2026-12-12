import { sample, unseen, rollout, estimates } from "./simulation.js";
self.onmessage = ({ data: { pos, choices, count } }) => {
  try {
    const rows = [],
      pool = unseen(pos);
    for (let i = 1; i <= count; i++) {
      const draw = sample(pos, pool);
      rows.push(choices.map((p) => rollout(pos, draw, p)));
      if (i === 1 || i % 5 === 0 || i === count)
        self.postMessage({ done: i, result: estimates(rows) });
    }
  } catch (e) {
    self.postMessage({ error: e.message || "解析に失敗しました" });
  }
};
