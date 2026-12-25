import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const errors = [];

function fail(message) {
  errors.push(message);
}

function requireFile(relPath) {
  if (!relPath) {
    return;
  }
  const full = resolve(dist, relPath);
  if (!existsSync(full) || !statSync(full).isFile()) {
    fail(`Отсутствует dist/${relPath}`);
  }
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else {
      const rel = relative(dist, full).split(sep).join("/");
      if (rel.endsWith(".map")) {
        fail(`Неожиданный sourcemap в dist: ${rel}`);
      }
      if (rel.endsWith(".ts") || rel.endsWith(".tsx")) {
        fail(`Исходники TypeScript попали в dist: ${rel}`);
      }
    }
  }
}

if (!existsSync(resolve(dist, "manifest.json"))) {
  console.error("dist/manifest.json не найден. Сначала выполните npm run build.");
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const manifest = JSON.parse(readFileSync(resolve(dist, "manifest.json"), "utf8"));

if (manifest.manifest_version !== 3) {
  fail("manifest_version должен быть 3");
}
if (manifest.version !== pkg.version) {
  fail(`Версия manifest (${manifest.version}) не совпадает с package.json (${pkg.version})`);
}
if (typeof manifest.name !== "string" || manifest.name.length === 0 || manifest.name.length > 45) {
  fail("name должен быть строкой длиной 1..45 символов");
}
if (
  typeof manifest.description !== "string" ||
  manifest.description.length === 0 ||
  manifest.description.length > 132
) {
  fail("description должен быть строкой длиной 1..132 символа");
}
if (!manifest.action?.default_popup) {
  fail("Не указан action.default_popup");
} else {
  requireFile(manifest.action.default_popup);
}
for (const file of Object.values(manifest.icons ?? {})) {
  requireFile(file);
}
for (const file of Object.values(manifest.action?.default_icon ?? {})) {
  requireFile(file);
}
if (manifest.background?.service_worker) {
  requireFile(manifest.background.service_worker);
}
for (const file of ["extractor.js", "highlighter.js", "autofill.js"]) {
  requireFile(file);
}
if (Array.isArray(manifest.permissions) && manifest.permissions.includes("storage")) {
  fail("Неиспользуемое разрешение storage");
}
if (!Array.isArray(manifest.host_permissions) || manifest.host_permissions.length === 0) {
  fail("Не заданы host_permissions");
}
walk(dist);

if (errors.length > 0) {
  console.error("Проверка dist не пройдена:");
  for (const error of errors) {
    console.error(` - ${error}`);
  }
  process.exit(1);
}

console.log(`dist OK: ${manifest.name} ${manifest.version}`);
