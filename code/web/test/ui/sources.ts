import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export interface Source {
  path: string;
  text: string;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

export function sources(dirs: readonly string[], extensions: readonly string[]): Source[] {
  return dirs
    .flatMap((dir) => walk(join(ROOT, dir)))
    .filter((path) => extensions.some((extension) => path.endsWith(extension)))
    .filter((path) => !path.endsWith(".test.ts"))
    .map((path) => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }));
}

export function source(path: string): Source {
  return { path, text: readFileSync(join(ROOT, path), "utf8") };
}

export function componentFolders(): string[] {
  return readdirSync(join(ROOT, "ui/components"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function namespaceOf(folder: string): string {
  return folder.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

export function ownsClass(namespace: string, className: string): boolean {
  return className === namespace || className.startsWith(`${namespace}__`) || className.startsWith(`${namespace}--`);
}

export function classesDefinedIn(css: string): string[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...withoutComments.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]);
}

const INTERPOLATION = "\u0000";

export function withoutInterpolations(text: string): string {
  let out = "";
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (depth === 0 && text[i] === "$" && text[i + 1] === "{") {
      depth = 1;
      i++;
      out += INTERPOLATION;
    } else if (depth > 0) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
    } else {
      out += text[i];
    }
  }
  return out;
}

export interface ClassUse {
  path: string;
  token: string;
  dynamic: boolean;
}

const CLASS_ATTRIBUTE = /class\s*=\s*"([^"]*)"/g;
const CLASS_NAME = /className\s*[:=]\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;
const CLASS_LIST_CALL = /classList\.(?:add|remove|toggle|contains)\(\s*(?:"([^"]*)"|'([^']*)')/g;

function tokensOf(path: string, value: string): ClassUse[] {
  return withoutInterpolations(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const at = token.indexOf(INTERPOLATION);
      return at < 0 ? { path, token, dynamic: false } : { path, token: token.slice(0, at), dynamic: true };
    });
}

export function classUses({ path, text }: Source): ClassUse[] {
  const uses: ClassUse[] = [];
  for (const m of text.matchAll(CLASS_ATTRIBUTE)) uses.push(...tokensOf(path, m[1]));
  for (const m of text.matchAll(CLASS_NAME)) uses.push(...tokensOf(path, m[1] ?? m[2] ?? m[3]));
  for (const call of text.matchAll(CLASS_LIST_CALL)) uses.push(...tokensOf(path, call[1] ?? call[2]));
  return uses;
}

export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

export interface AtRule {
  name: string;
  prelude: string;
  bodyStart: number;
  bodyEnd: number;
}

export function atRules(css: string): AtRule[] {
  const rules: AtRule[] = [];
  for (const match of css.matchAll(/@([a-z-]+)/g)) {
    const open = css.indexOf("{", match.index);
    const terminator = css.indexOf(";", match.index);
    if (open < 0 || (terminator >= 0 && terminator < open)) continue;
    let depth = 0;
    let close = open;
    for (; close < css.length; close++) {
      if (css[close] === "{") depth++;
      else if (css[close] === "}" && --depth === 0) break;
    }
    rules.push({
      name: match[1],
      prelude: css.slice(match.index + match[0].length, open).trim(),
      bodyStart: open + 1,
      bodyEnd: close,
    });
  }
  return rules;
}
