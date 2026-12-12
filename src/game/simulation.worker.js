import { simulations, estimates, analysisVersion } from "./simulation.js";
self.onmessage = ({ data: config }) => {
  try {
    const rows = [];
    for (const row of simulations(config)) {
      rows.push(row);
      const done = rows.length;
      if (done === 1 || done % 5 === 0 || done === config.count) {
        self.postMessage({
          version: analysisVersion,
          config,
          done,
          result: estimates(rows),
        });
      }
    }
  } catch (e) {
    self.postMessage({ error: e.message || "解析に失敗しました" });
  }
};
