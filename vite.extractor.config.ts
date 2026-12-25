import { defineConfig } from "vite";

// Extractor запускается в MAIN-мире страницы (через chrome.scripting.executeScript),
// поэтому собирается как самодостаточный IIFE: dist/extractor.js.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: "src/extractor.ts",
      formats: ["iife"],
      name: "Extractor",
      fileName: () => "extractor.js",
    },
  },
});
