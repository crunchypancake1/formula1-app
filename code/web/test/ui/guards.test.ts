import { describe, expect, it } from "vitest";
import {
  classesDefinedIn,
  classUses,
  componentFolders,
  namespaceOf,
  ownsClass,
  source,
  sources,
  withoutInterpolations,
  type Source,
} from "./sources";

const RAW_COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g;
const LIVERY_COLOUR_CAP = 16;
const LAYOUT_TAGS = new Set(["div", "span", "section", "ul", "li"]);
const TYPE_KEYWORDS = new Set(["string", "number", "boolean", "unknown", "void", "never", "any", "null", "undefined", "object", "symbol", "bigint", "const", "typeof", "keyof", "readonly"]);

const uiTs = sources(["ui"], [".ts"]);
const uiCss = sources(["ui"], [".css"]);
const clientTs = sources(["client"], [".ts"]);
const clientCss = sources(["client"], [".css"]);
const serverMarkup = [source("worker/shell.ts"), source("worker/newsPages.ts")];

const componentCss = uiCss.filter((file) => file.path.startsWith("ui/components/"));
const baseCss = uiCss.find((file) => file.path === "ui/base.css")!;
const viewCss = clientCss;
const definingFiles: Source[] = [baseCss, ...componentCss, ...viewCss];
const defined = new Set(definingFiles.flatMap((file) => classesDefinedIn(file.text)));
const namespaces = componentFolders().map(namespaceOf);
const ownedByComponent = (className: string) => namespaces.some((ns) => ownsClass(ns, className));

function matches(file: Source, pattern: RegExp): string[] {
  return [...file.text.matchAll(pattern)].map((m) => `${file.path}: ${m[0]}`);
}

describe("no raw colours", () => {
  const scanned = [...uiTs, ...uiCss, ...clientTs, ...clientCss, ...serverMarkup].filter(
    (file) => !["ui/tokens.css", "ui/theme.ts", "ui/teams.ts"].includes(file.path)
  );

  it("keeps hex, rgb() and hsl() out of components, views and shells", () => {
    expect(scanned.flatMap((file) => matches(file, RAW_COLOUR))).toEqual([]);
  });

  it("caps the livery table, the only colour data outside tokens.css", () => {
    const teams = source("ui/teams.ts");
    expect(teams.text.match(RAW_COLOUR)?.length ?? 0).toBeLessThanOrEqual(LIVERY_COLOUR_CAP);
  });
});

describe("class names", () => {
  const scanned = [...uiTs, ...clientTs, source("worker/newsPages.ts")];

  it("resolve to a class defined in base, a component or a view stylesheet", () => {
    const unknown = scanned
      .flatMap(classUses)
      .filter((use) => (use.dynamic ? use.token !== "" && ![...defined].some((c) => c.startsWith(use.token)) : !defined.has(use.token)))
      .map((use) => `${use.path}: ${use.token}${use.dynamic ? "…" : ""}`);
    expect(unknown).toEqual([]);
  });

  it("include every namespaced class a component names outside a class attribute", () => {
    const missing = componentFolders().flatMap((folder) => {
      const ns = namespaceOf(folder);
      const files = uiTs.filter((file) => file.path.startsWith(`ui/components/${folder}/`));
      return files.flatMap((file) =>
        [...withoutInterpolations(file.text).matchAll(new RegExp(`\\b${ns}(?:__|--)[a-z0-9-]*`, "g"))]
          .map((m) => m[0])
          .filter((token) => ![...defined].some((c) => (token.endsWith("-") || token.endsWith("_") ? c.startsWith(token) : c === token)))
          .map((token) => `${file.path}: ${token}`)
      );
    });
    expect(missing).toEqual([]);
  });
});

describe("class ownership", () => {
  it("lets a component stylesheet define only its own namespace", () => {
    const foreign = componentCss.flatMap((file) => {
      const folder = file.path.split("/")[2];
      const ns = namespaceOf(folder);
      return classesDefinedIn(file.text)
        .filter((className) => !ownsClass(ns, className))
        .map((className) => `${file.path}: .${className}`);
    });
    expect(foreign).toEqual([]);
  });

  it("keeps component classes out of base.css and the view stylesheets", () => {
    const intruders = [baseCss, ...viewCss].flatMap((file) =>
      classesDefinedIn(file.text)
        .filter(ownedByComponent)
        .map((className) => `${file.path}: .${className}`)
    );
    expect(intruders).toEqual([]);
  });

  it("defines each class in exactly one stylesheet", () => {
    const owners = new Map<string, Set<string>>();
    for (const file of definingFiles) {
      for (const className of classesDefinedIn(file.text)) owners.set(className, (owners.get(className) ?? new Set()).add(file.path));
    }
    const shared = [...owners].filter(([, files]) => files.size > 1).map(([className, files]) => `.${className}: ${[...files].join(", ")}`);
    expect(shared).toEqual([]);
  });
});

describe("inline styles", () => {
  const STYLE_ATTRIBUTE = /style\s*=\s*"([^"]*)"/g;

  it("are absent from views and shells", () => {
    const found = [...clientTs, ...serverMarkup].flatMap((file) => matches(file, /\bstyle\s*=/g));
    expect(found).toEqual([]);
  });

  it("only set custom properties inside components", () => {
    const found = uiTs.flatMap((file) =>
      [...file.text.matchAll(STYLE_ATTRIBUTE)].filter((m) => !m[1].startsWith("--")).map((m) => `${file.path}: ${m[0]}`)
    );
    expect(found).toEqual([]);
  });
});

describe("markup in views", () => {
  const tagsOf = (file: Source) =>
    [...file.text.matchAll(/<([a-z][a-z0-9]*)(?=[\s>/])/g)].map((m) => m[1]).filter((tag) => !TYPE_KEYWORDS.has(tag));

  it("hold no tag beyond the layout containers", () => {
    const foreign = clientTs.flatMap((file) => tagsOf(file).filter((tag) => !LAYOUT_TAGS.has(tag)).map((tag) => `${file.path}: <${tag}>`));
    expect(foreign).toEqual([]);
  });

  it("pick no class variant by interpolation", () => {
    const interpolated = clientTs.flatMap(classUses).filter((use) => use.dynamic).map((use) => `${use.path}: ${use.token}…`);
    expect(interpolated).toEqual([]);
  });
});

describe("components", () => {
  const index = source("ui/components/index.ts").text;

  it("are each exported from index.ts", () => {
    const missing = componentFolders().flatMap((folder) => {
      const problems: string[] = [];
      if (!index.includes(`export * from "./${folder}/${folder}";`)) problems.push(`${folder}: not exported from index.ts`);
      return problems;
    });
    expect(missing).toEqual([]);
  });

  it("each keep their markup, style and test in a folder named after them", async () => {
    const { readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { ROOT } = await import("./sources");
    const broken = componentFolders().flatMap((folder) => {
      const files = readdirSync(join(ROOT, "ui/components", folder));
      return [`${folder}.ts`, `${folder}.test.ts`].filter((file) => !files.includes(file)).map((file) => `${folder}: missing ${file}`);
    });
    expect(broken).toEqual([]);
  });

  it("do not reach into views or the worker", () => {
    const imports = uiTs.flatMap((file) => matches(file, /from "(?:\.\.\/)+(?:client|worker)\/[^"]*"/g));
    expect(imports).toEqual([]);
  });
});
