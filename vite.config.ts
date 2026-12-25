import { defineConfig } from "vite";

// Сборка popup-страницы (HTML + модульные скрипты + CSS).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    // dist очищается скриптом scripts/clean.mjs, чтобы watch-сборки не удаляли файлы друг друга.
    emptyOutDir: false,
    rollupOptions: {
      input: { popup: "popup.html" },
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});
