import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

const out = "public/build";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entryPoints: { dashboard: "client/dashboard/main.ts", me: "client/me/main.ts" },
  outdir: out,
  bundle: true,
  format: "esm",
  target: "es2020",
  minify: true,
  sourcemap: false,
  logLevel: "info",
});

function cssFiles(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return cssFiles(path);
      return entry.name.endsWith(".css") ? [path] : [];
    });
}

const layers = [
  { name: "tokens", files: ["ui/tokens.css"] },
  { name: "base", files: ["ui/base.css"] },
  { name: "components", files: cssFiles("ui/components") },
  { name: "views", files: cssFiles("client") },
];

const bundle = [
  `@layer ${layers.map((layer) => layer.name).join(", ")};`,
  ...layers.map(({ name, files }) => `@layer ${name} {\n${files.map((file) => readFileSync(file, "utf8")).join("\n")}\n}`),
].join("\n");

writeFileSync(`${out}/styles.css`, bundle);
