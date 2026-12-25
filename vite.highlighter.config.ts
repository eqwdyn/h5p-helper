import { defineConfig } from "vite";

// Highlighter запускается в MAIN-мире каждого фрейма: подсвечивает ответы в DOM H5P.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: "src/highlighter.ts",
      formats: ["iife"],
      name: "Highlighter",
      fileName: () => "highlighter.js",
    },
  },
});
