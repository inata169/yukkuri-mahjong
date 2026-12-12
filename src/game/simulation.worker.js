import { batches } from "./experiment.js";
self.onmessage = ({ data: { config, checkpoint } }) => {
  try {
    for (const update of batches(config, checkpoint)) self.postMessage(update);
  } catch (e) {
    self.postMessage({ error: e.message || "解析に失敗しました" });
  }
};
