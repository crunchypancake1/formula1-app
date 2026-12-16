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

const stylesheets = [
  "ui/tokens.css",
  "ui/base.css",
  ...cssFiles("ui/components"),
  "client/dashboard/map.css",
  "client/shared/tip.css",
  "client/styles.css",
];

writeFileSync(`${out}/styles.css`, stylesheets.map((file) => readFileSync(file, "utf8")).join("\n"));
