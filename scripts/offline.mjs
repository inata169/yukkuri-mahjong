import fs from "node:fs";
import { createHash } from "node:crypto";
const dir = new URL("../docs/", import.meta.url);
const files = fs
  .readdirSync(dir, { recursive: true })
  .filter(
    (f) =>
      !f.startsWith(".") &&
      f !== "sw.js" &&
      fs.statSync(new URL(f, dir)).isFile(),
  )
  .map((f) => f.replaceAll("\\", "/"))
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(fs.readFileSync(new URL(f, dir)));
const code = fs.readFileSync(new URL("./sw.js", import.meta.url), "utf8");
fs.writeFileSync(
  new URL("sw.js", dir),
  'const version="' +
    hash.update(code).digest("hex").slice(0, 16) +
    '",files=' +
    JSON.stringify(files) +
    ";\n" +
    code,
);
