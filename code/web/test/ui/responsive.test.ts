import { describe, expect, it } from "vitest";
import { atRules, sources, stripComments, type AtRule, type Source } from "./sources";

const BREAKPOINTS = [30, 40, 60, 100];
const DEVICE_FEATURES = new Set(["hover", "any-hover", "pointer", "any-pointer", "prefers-reduced-motion"]);
const CONTAINER_FILES = new Set(["ui/base.css", "ui/components/panel/panel.css", "ui/components/newsPage/newsPage.css"]);
const BASE = "ui/base.css";
const TOKENS = "ui/tokens.css";

const stylesheets: Source[] = sources(["ui", "client"], [".css"]).map(({ path, text }) => ({ path, text: stripComments(text) }));
const outsideTokens = stylesheets.filter((file) => file.path !== TOKENS);

interface Located {
  file: Source;
  rule: AtRule;
}

const queries: Located[] = stylesheets.flatMap((file) =>
  atRules(file.text)
    .filter((rule) => rule.name === "media" || rule.name === "container")
    .map((rule) => ({ file, rule }))
);

function snippets(pattern: RegExp, files: readonly Source[] = outsideTokens): string[] {
  return files.flatMap((file) => [...file.text.matchAll(pattern)].map((m) => `${file.path}: ${m[0].trim()}`));
}

describe("responsive strategy", () => {
  it("queries width only with >= on the breakpoint scale", () => {
    const allowed = new RegExp(`(?<![-\\w])width\\b(?!\\s*>=\\s*(?:${BREAKPOINTS.join("|")})rem\\b)`);
    const offending = queries
      .filter(({ rule }) => /min-width|max-width|<|>(?!=)/.test(rule.prelude) || allowed.test(rule.prelude))
      .map(({ file, rule }) => `${file.path}: @${rule.name} ${rule.prelude}`);
    expect(offending).toEqual([]);
  });

  it("limits @media to device features outside base.css", () => {
    const offending = queries
      .filter(({ file, rule }) => rule.name === "media" && file.path !== BASE)
      .filter(({ rule }) => [...rule.prelude.matchAll(/\(\s*([a-z-]+)/g)].some((m) => !DEVICE_FEATURES.has(m[1])))
      .map(({ file, rule }) => `${file.path}: @media ${rule.prelude}`);
    expect(offending).toEqual([]);
  });

  it("queries only the page or panel container and declares containers in three places", () => {
    const unnamed = queries
      .filter(({ rule }) => rule.name === "container" && !/^(?:page|panel)\b/.test(rule.prelude))
      .map(({ file, rule }) => `${file.path}: @container ${rule.prelude}`);
    const misplaced = snippets(/(?<![-\w@])container(?:-type|-name)?\s*:[^;}]*/g, stylesheets.filter((file) => !CONTAINER_FILES.has(file.path)));
    expect([...unnamed, ...misplaced]).toEqual([]);
  });

  it("takes font sizes from the type scale", () => {
    const declared = (property: RegExp, valid: RegExp) =>
      outsideTokens.flatMap((file) =>
        [...file.text.matchAll(property)]
          .filter((m) => !valid.test(m[1].trim()))
          .map((m) => `${file.path}: ${m[0].trim()}`)
      );
    const sizes = declared(/(?<![-\w])font-size\s*:\s*([^;}]+)/g, /^(?:var\(--step-|inherit$|[\d.]+em$)/);
    const shorthands = declared(/(?<![-\w])font\s*:\s*([^;}]+)/g, /^(?:inherit$|(?:\d+\s+)?var\(--(?:step--?\d|map-label-size)\))/);
    expect([...sizes, ...shorthands]).toEqual([]);
  });

  it("keeps pixel lengths above 2px in tokens.css", () => {
    const large = snippets(/(?<![\w.-])(\d*\.?\d+)px\b/g).filter((snippet) => parseFloat(snippet.slice(snippet.lastIndexOf(" ") + 1)) > 2);
    expect(large).toEqual([]);
  });

  it("uses dynamic or small viewport heights, never vh", () => {
    expect(snippets(/[\d.]vh\b/g, stylesheets)).toEqual([]);
  });

  it("applies :hover only where hover is supported", () => {
    const hoverBlocks = queries.filter(({ rule }) => rule.name === "media" && /\(\s*(?:any-)?hover\s*:\s*hover\s*\)/.test(rule.prelude));
    const offending = stylesheets.flatMap((file) =>
      [...file.text.matchAll(/:hover\b/g)]
        .filter((m) => !hoverBlocks.some(({ file: owner, rule }) => owner === file && m.index >= rule.bodyStart && m.index < rule.bodyEnd))
        .map((m) => `${file.path}: ${file.text.slice(Math.max(0, m.index - 30), m.index + 6).trim()}`)
    );
    expect(offending).toEqual([]);
  });

  it("describes layout with logical properties", () => {
    const physical = snippets(/(?:^|[;{\s])((?:[a-z]+-)*(?:left|right|top|bottom)(?:-[a-z]+)*)\s*:/gm, stylesheets);
    const aligned = snippets(/text-align\s*:\s*(?:left|right)\b/g, stylesheets);
    expect([...physical, ...aligned]).toEqual([]);
  });

  it("leaves layers to the build and keeps !important to the reduced-motion reset", () => {
    const layers = snippets(/@layer\b/g, stylesheets);
    const reducedMotion = queries.filter(({ file, rule }) => file.path === BASE && /prefers-reduced-motion/.test(rule.prelude));
    const important = stylesheets.flatMap((file) =>
      [...file.text.matchAll(/!important/g)]
        .filter((m) => !reducedMotion.some(({ file: owner, rule }) => owner === file && m.index >= rule.bodyStart && m.index < rule.bodyEnd))
        .map(() => `${file.path}: !important`)
    );
    expect([...layers, ...important]).toEqual([]);
  });
});
