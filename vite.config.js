import pkg from "./package.json" with {type:"json"};
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  define: { __VERSION__: JSON.stringify(pkg.version) },
  plugins: [react()],
  base: "./",
  build: { outDir: "docs", target: "es2020" },
});
