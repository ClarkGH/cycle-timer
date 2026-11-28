import { defineConfig } from "vite";

// `pnpm build` makes one ES module, dist/cycle-timer.js, that defines
// <cycle-timer> when loaded. The portfolio copies it in (scripts/vendor.mjs).
export default defineConfig({
  build: {
    copyPublicDir: false,
    minify: true,
    lib: {
      entry: "src/cycle-timer.ts",
      formats: ["es"],
      fileName: () => "cycle-timer.js",
    },
  },
});
