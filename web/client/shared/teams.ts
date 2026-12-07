export const TEAM_COLORS: Readonly<Record<string, string>> = {
  MERCEDES: "#27f4d2",
  FERRARI: "#e8002d",
  RED_BULL_RACING: "#3671c6",
  WILLIAMS: "#64c4ff",
  ASTON_MARTIN: "#229971",
  ALPINE: "#0093cc",
  RB: "#6692ff",
  HAAS: "#b6babd",
  MCLAREN: "#ff8000",
  SAUBER: "#52e252",
  AUDI: "#bb0a30",
  CADILLAC: "#8a8f98",
};

export const FALLBACK_TEAM_COLOR = "#7a7a86";

export const TEAM_LOGO_SLUGS: Readonly<Record<string, string>> = {
  MERCEDES: "mercedes",
  FERRARI: "ferrari",
  RED_BULL_RACING: "red-bull-racing",
  WILLIAMS: "williams",
  ASTON_MARTIN: "aston-martin",
  ALPINE: "alpine",
  RB: "rb",
  HAAS: "haas",
  MCLAREN: "mclaren",
  SAUBER: "sauber",
  AUDI: "audi",
  CADILLAC: "cadillac",
};

/** `MCLAREN_26` → `MCLAREN`. */
export function teamBase(teamName: string | null | undefined): string {
  return String(teamName ?? "").replace(/_\d+$/, "");
}

export function teamColor(teamName: string | null | undefined): string {
  return TEAM_COLORS[teamBase(teamName)] ?? FALLBACK_TEAM_COLOR;
}

export function teamSlug(teamName: string | null | undefined): string | null {
  return TEAM_LOGO_SLUGS[teamBase(teamName)] ?? null;
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG relative luminance of an sRGB colour. */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Black or near-white text, whichever reads better on `hex`. */
export function contrastColor(hex: string): string {
  return luminance(hex) > 0.18 ? "#0a0a0d" : "#f5f5f7";
}

export const PANEL_BG = "#16161c";

/**
 * Lightens `hex` toward white until it reaches `minRatio` contrast on `bg`, so a
 * dark team colour such as Audi's can colour a driver name.
 */
export function textSafe(hex: string, bg: string = PANEL_BG, minRatio = 4.5): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  let t = 0;
  let current = hex;
  while (contrastRatio(current, bg) < minRatio && t < 1) {
    t = Math.min(1, t + 0.05);
    current = toHex([rgb[0] + (255 - rgb[0]) * t, rgb[1] + (255 - rgb[1]) * t, rgb[2] + (255 - rgb[2]) * t]);
  }
  return current;
}

export function teamTextColor(teamName: string | null | undefined): string {
  return textSafe(teamColor(teamName));
}

/** An unknown team (a game patch adding one before its logo ships) renders no image rather than a broken one. */
export function teamLogoHtml(teamName: string | null | undefined): string {
  const slug = teamSlug(teamName);
  if (!slug) return "";
  return `<img class="team-logo" src="/images/team-logos/${slug}.png" loading="lazy" alt="" onerror="this.style.display='none'">`;
}
