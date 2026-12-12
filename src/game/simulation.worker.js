import { ronBatches } from "./ron.js";
import { batches } from "./experiment.js";
self.onmessage = ({ data: { config, checkpoint } }) => {
  try {
    const updates =
      config.mode === "ron" ? ronBatches(config) : batches(config, checkpoint);
    for (const update of updates) self.postMessage(update);
  } catch (e) {
    self.postMessage({ error: e.message || "解析に失敗しました" });
  }
};
