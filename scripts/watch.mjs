import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const viteBin = resolve(root, "node_modules/vite/bin/vite.js");

// Очищаем dist один раз перед стартом, чтобы параллельные вотчеры не мешали друг другу.
rmSync(resolve(root, "dist"), { recursive: true, force: true });

const targets = [
  { name: "popup", args: ["build", "--watch"] },
  {
    name: "extractor",
    args: ["build", "--watch", "--config", "vite.extractor.config.ts"],
  },
  {
    name: "highlighter",
    args: ["build", "--watch", "--config", "vite.highlighter.config.ts"],
  },
  {
    name: "autofill",
    args: ["build", "--watch", "--config", "vite.autofill.config.ts"],
  },
];

const children = [];
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  for (const child of children) {
    if (child.exitCode === null && !child.killed) {
      child.kill();
    }
  }

  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

for (const target of targets) {
  const child = spawn(process.execPath, [viteBin, ...target.args], {
    cwd: root,
    stdio: "inherit",
  });

  children.push(child);

  child.on("error", (error) => {
    console.error(`[watch] не удалось запустить ${target.name}:`, error);
    shutdown(1);
  });

  child.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[watch] процесс ${target.name} завершился с кодом ${code ?? "null"}`);
      shutdown(code ?? 1);
    }
  });
}

console.log(
  "[watch] следят popup, extractor, highlighter и autofill. После пересборки обновите расширение " +
    "в chrome://extensions, а открытую страницу — клавишей F5. Ctrl+C — остановить.",
);
