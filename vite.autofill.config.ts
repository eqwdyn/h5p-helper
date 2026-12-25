import { defineConfig } from "vite";

// Autofill запускается в MAIN-мире каждого фрейма: проставляет ответы в H5P.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: "src/autofill.ts",
      formats: ["iife"],
      name: "Autofill",
      fileName: () => "autofill.js",
    },
  },
});
