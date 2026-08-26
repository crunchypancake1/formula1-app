/**
 * The live dashboard's HTML shell. Everything renders client-side from
 * `/api/live`, polled on an interval — there is no server-rendered state here
 * beyond the static shell, which keeps this a plain Hono route (see
 * `worker/index.ts`) rather than needing a frontend build step.
 */
export function renderDashboard(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0a0a0d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/images/logo.png">
<title>F1 Live Dashboard</title>
<style>${STYLES}</style>
</head>
<body>
<div id="app">
  <div class="boot">Connecting&hellip;</div>
</div>
<script>${SCRIPT}</script>
</body>
</html>`;
}

const STYLES = `
:root {
  color-scheme: dark;
  --bg: #0a0a0d;
  --panel: #16161c;
  --panel-alt: #1d1d25;
  --border: #2a2a34;
  --text: #eaeaef;
  --text-dim: #9494a3;
  --accent: #e10600;
  --purple: #b833ff;
  --green: #2ecc71;
  --yellow: #f5c518;
  --blue: #3b82f6;

  --mercedes: #27f4d2; --ferrari: #e8002d; --red-bull-racing: #3671c6;
  --williams: #64c4ff; --aston-martin: #229971; --alpine: #0093cc;
  --rb: #6692ff; --haas: #b6babd; --mclaren: #ff8000; --sauber: #52e252;
  --audi: #bb0a30; --cadillac: #8a8f98; --team-fallback: #7a7a86;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
}

.boot {
  display: grid;
  place-items: center;
  min-height: 100vh;
  color: var(--text-dim);
  font-size: 1.1rem;
}

#app { min-height: 100vh; }

/* ---- empty state ---- */
.empty {
  display: grid;
  place-items: center;
  min-height: 100vh;
  text-align: center;
  padding: 2rem;
}
.empty svg { width: 56px; height: 56px; color: var(--text-dim); margin-bottom: 1rem; }
.empty h1 { font-size: 1.4rem; margin: 0 0 0.5rem; }
.empty p { color: var(--text-dim); max-width: 32rem; margin: 0; }

/* ---- layout ---- */
.dashboard { max-width: 1400px; margin: 0 auto; padding: 1rem clamp(0.75rem, 2vw, 2rem) 3rem; }

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  padding: 1rem 0;
  border-bottom: 1px solid var(--border);
  margin-bottom: 1rem;
}
.header-left { display: flex; align-items: center; gap: 0.9rem; }
.live-badge {
  display: inline-flex; align-items: center; gap: 0.4rem;
  background: var(--accent); color: #fff;
  font-weight: 700; font-size: 0.72rem; letter-spacing: 0.06em;
  padding: 0.28rem 0.6rem; border-radius: 4px;
}
.live-badge .dot { width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: pulse 1.4s infinite; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
.session-type { font-size: 1.3rem; font-weight: 700; }
.track-line { color: var(--text-dim); font-size: 0.9rem; }

.header-right { display: flex; gap: 1.75rem; align-items: center; flex-wrap: wrap; }
.stat { text-align: right; }
.stat .value { font-size: 1.3rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.stat .label { font-size: 0.68rem; color: var(--text-dim); letter-spacing: 0.06em; text-transform: uppercase; }
.your-race-link {
  display: inline-flex; align-items: center; gap: 0.4rem;
  background: var(--panel-alt); border: 1px solid var(--border); color: var(--text);
  padding: 0.45rem 0.8rem; border-radius: 6px; font-size: 0.82rem; font-weight: 600; text-decoration: none;
}
.your-race-link:hover { border-color: var(--accent); }

.status-strip { display: flex; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 1rem; }
.pill {
  display: inline-flex; align-items: center; gap: 0.4rem;
  background: var(--panel); border: 1px solid var(--border);
  padding: 0.35rem 0.7rem; border-radius: 999px; font-size: 0.8rem; color: var(--text-dim);
}
.pill.warn { border-color: var(--yellow); color: var(--yellow); }
.pill.danger { border-color: var(--accent); color: var(--accent); background: rgba(225,6,0,0.08); }
.pill.safety { border-color: var(--yellow); color: var(--yellow); }

.grid {
  display: grid;
  grid-template-columns: minmax(320px, 1fr) minmax(420px, 1.4fr);
  gap: 1rem;
}
@media (max-width: 980px) { .grid { grid-template-columns: 1fr; } }

@media (max-width: 640px) {
  .dashboard { padding: 0.75rem 0.6rem 2rem; }
  .header { flex-direction: column; align-items: flex-start; }
  .header-right { width: 100%; justify-content: space-between; gap: 0.75rem; }
  .session-type { font-size: 1.1rem; }
  .panel { padding: 0.65rem; }
  th.col-int, td.col-int, th.col-lastlap, td.col-lastlap { display: none; }
  table.board { font-size: 0.8rem; }
  .your-race-link { min-height: 44px; padding: 0.6rem 0.9rem; }
  .driver-code { display: inline; }
  .driver-name { display: none; }
}

.panel {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 1rem;
}
.panel h2 {
  font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--text-dim); margin: 0 0 0.75rem;
}

/* ---- track map ----
   The layout SVGs ship their own <style> block, but an inline SVG's style
   element is document-global, so its bare .zone / .corner-num / .corner-dot /
   .sf-line rules would apply to the whole page. It is stripped on injection
   (see ensureTrackMap) and its rules live here instead, scoped to the map. */
.track-map-wrap { position: relative; aspect-ratio: 4 / 3; }
.track-map-wrap svg.layout { width: 100%; height: 100%; color: #3a3a46; }
.track-map-wrap .zone {
  color: #3a3a46; stroke: currentColor; fill: none;
  stroke-width: 10; stroke-linejoin: round; stroke-linecap: round; opacity: 0.85;
}
.track-map-wrap .corner-num, .track-map-wrap .corner-dot { fill: #4b4b5a; stroke: none; }
.track-map-wrap .corner-num { font: bold 12px Arial, sans-serif; }
.track-map-wrap .sf-line { stroke: currentColor; stroke-width: 3; }
.car-dot {
  position: absolute; top: 0; left: 0; width: 18px; height: 18px; border-radius: 50%;
  border: 2px solid #0a0a0d;
  display: grid; place-items: center;
  font-size: 9px; font-weight: 800;
  z-index: 2;
  will-change: transform;
}
.car-dot.player-focus { box-shadow: 0 0 0 2px #fff; }
.no-map { display: grid; place-items: center; height: 100%; color: var(--text-dim); font-size: 0.85rem; text-align: center; }

/* ---- leaderboard ---- */
.board-wrap { overflow-x: auto; }
table.board { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
table.board th {
  text-align: left; font-size: 0.68rem; letter-spacing: 0.05em; text-transform: uppercase;
  color: var(--text-dim); padding: 0.4rem 0.5rem; border-bottom: 1px solid var(--border);
}
table.board td { padding: 0.45rem 0.5rem; border-bottom: 1px solid var(--border); vertical-align: middle; }
table.board tr:last-child td { border-bottom: none; }
table.board tr.retired td { opacity: 0.45; }
.pos { font-weight: 800; font-variant-numeric: tabular-nums; width: 1.6rem; }
.team-bar { display: inline-block; width: 4px; height: 1.4rem; border-radius: 2px; margin-right: 0.55rem; vertical-align: middle; }
.driver-name { font-weight: 600; }
.driver-cell { display: flex; align-items: center; }
.team-logo { width: 1.3rem; height: 1.3rem; object-fit: contain; margin-right: 0.5rem; flex: none; }
.driver-code { display: none; font-weight: 700; letter-spacing: 0.03em; }
.num-tag { color: var(--text-dim); font-size: 0.72rem; margin-left: 0.4rem; }
.mono { font-variant-numeric: tabular-nums; }
.lap-time.session-fastest { color: var(--purple); font-weight: 700; }
.lap-time.personal-best { color: var(--green); font-weight: 700; }
.tyre {
  display: inline-flex; align-items: center; justify-content: center;
  width: 1.4rem; height: 1.4rem; border-radius: 50%; font-size: 0.62rem; font-weight: 800;
  border: 2px solid currentColor;
}
.tyre.soft { color: #e8002d; } .tyre.medium { color: #f5c518; } .tyre.hard { color: #d8d8d8; }
.tyre.inter { color: #2ecc71; } .tyre.wet { color: #3b82f6; } .tyre.unknown { color: #7a7a86; }
.badge { font-size: 0.66rem; font-weight: 700; padding: 0.1rem 0.4rem; border-radius: 3px; letter-spacing: 0.04em; }
.badge.pit { background: rgba(59,130,246,0.18); color: var(--blue); }
.badge.boost { background: rgba(46,204,113,0.18); color: var(--green); }
.badge.out { background: rgba(148,148,163,0.18); color: var(--text-dim); }
.cutoff-row td { padding: 0.15rem 0.5rem; border-bottom: 1px dashed var(--accent); position: relative; }
.cutoff-label {
  font-size: 0.62rem; letter-spacing: 0.06em; color: var(--accent); font-weight: 700;
  text-align: center; display: block; padding-top: 0.15rem;
}

/* ---- feed ---- */
.feed { grid-column: 1 / -1; }
.feed-list { list-style: none; margin: 0; padding: 0; max-height: 360px; overflow-y: auto; }
.feed-list li {
  display: flex; gap: 0.6rem; align-items: flex-start;
  padding: 0.5rem 0.25rem; border-bottom: 1px solid var(--border); font-size: 0.85rem;
}
.feed-list li:last-child { border-bottom: none; }
.feed-time { color: var(--text-dim); font-variant-numeric: tabular-nums; font-size: 0.75rem; width: 4.2rem; flex: none; margin-top: 0.15rem; }
.feed-icon { width: 16px; height: 16px; flex: none; margin-top: 0.1rem; }
.feed-icon svg { width: 100%; height: 100%; display: block; }
.feed-icon.flag { color: var(--text-dim); }
.feed-icon.lights { color: var(--yellow); }
.feed-icon.drs { color: var(--green); }
.feed-icon.safety-car { color: var(--yellow); }
.feed-icon.penalty { color: var(--accent); }
.feed-icon.retirement { color: var(--text-dim); }
.feed-icon.fastest-lap { color: var(--purple); }
.feed-message { flex: 1; min-width: 0; overflow-wrap: break-word; }
.feed-empty { color: var(--text-dim); font-size: 0.85rem; padding: 0.5rem 0.25rem; }
`;

const SCRIPT = `
(function () {
  var POLL_MS = 3000;
  var app = document.getElementById("app");
  var svgCache = {};

  var TEAM_COLOR_VARS = {
    MERCEDES: "--mercedes", FERRARI: "--ferrari", RED_BULL_RACING: "--red-bull-racing",
    WILLIAMS: "--williams", ASTON_MARTIN: "--aston-martin", ALPINE: "--alpine",
    RB: "--rb", HAAS: "--haas", MCLAREN: "--mclaren", SAUBER: "--sauber",
    AUDI: "--audi", CADILLAC: "--cadillac"
  };

  // Actual hex values behind the CSS vars above — needed at runtime to compute
  // dot-text contrast, since a var() reference can't be read back as an RGB triple.
  var TEAM_COLOR_HEX = {
    MERCEDES: "#27f4d2", FERRARI: "#e8002d", RED_BULL_RACING: "#3671c6",
    WILLIAMS: "#64c4ff", ASTON_MARTIN: "#229971", ALPINE: "#0093cc",
    RB: "#6692ff", HAAS: "#b6babd", MCLAREN: "#ff8000", SAUBER: "#52e252",
    AUDI: "#bb0a30", CADILLAC: "#8a8f98"
  };

  var TEAM_LOGO_SLUGS = {
    MERCEDES: "mercedes", FERRARI: "ferrari", RED_BULL_RACING: "red-bull-racing",
    WILLIAMS: "williams", ASTON_MARTIN: "aston-martin", ALPINE: "alpine",
    RB: "rb", HAAS: "haas", MCLAREN: "mclaren", SAUBER: "sauber",
    AUDI: "audi", CADILLAC: "cadillac"
  };

  var ICONS = {
    "flag-chequered": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h14v8H5z"/><rect x="5" y="4" width="3.5" height="4" fill="currentColor" stroke="none"/><rect x="12" y="4" width="3.5" height="4" fill="currentColor" stroke="none"/><rect x="8.5" y="8" width="3.5" height="4" fill="currentColor" stroke="none"/><rect x="15.5" y="8" width="3.5" height="4" fill="currentColor" stroke="none"/></svg>',
    "flag-red": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h14l-3 4 3 4H5" fill="currentColor"/></svg>',
    "flag-yellow": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h14l-3 4 3 4H5" fill="currentColor"/></svg>',
    lights: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="4" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="2" fill="currentColor" stroke="none"/></svg>',
    drs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h13"/><path d="M13 6l6 6-6 6"/></svg>',
    "safety-car": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16l1.5-5A2 2 0 0 1 6.4 9.6h11.2a2 2 0 0 1 1.9 1.4L21 16"/><rect x="2" y="16" width="20" height="3" rx="1"/><circle cx="7" cy="19" r="1.3" fill="currentColor" stroke="none"/><circle cx="17" cy="19" r="1.3" fill="currentColor" stroke="none"/></svg>',
    "lap-invalid": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>',
    "time-penalty": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    "drive-through": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h13"/><path d="M12 7l5 5-5 5"/><path d="M20 5v14"/></svg>',
    "stop-go": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2z"/><path d="M12 9v5"/><circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none"/></svg>',
    disqualified: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
    "grid-penalty": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/></svg>',
    retirement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2-2z"/></svg>',
    "fastest-lap": '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>'
  };

  var TRACK_SLUGS = {
    MELBOURNE: "melbourne", SHANGHAI: "shanghai", SAKHIR_BAHRAIN: "sakhir-bahrain",
    CATALUNYA: "catalunya", MONACO: "monaco", MONTREAL: "montreal",
    SILVERSTONE: "silverstone", SILVERSTONE_REVERSE: "silverstone",
    HUNGARORING: "hungaroring", SPA: "spa", MONZA: "monza", SINGAPORE: "singapore",
    SUZUKA: "suzuka", ABU_DHABI: "abu-dhabi", TEXAS: "texas", BRAZIL: "brazil",
    AUSTRIA: "austria", AUSTRIA_REVERSE: "austria", MEXICO: "mexico",
    BAKU_AZERBAIJAN: "baku-azerbaijan", ZANDVOORT: "zandvoort", ZANDVOORT_REVERSE: "zandvoort",
    IMOLA: "imola", JEDDAH: "jeddah", MIAMI: "miami", LAS_VEGAS: "las-vegas", LOSAIL: "losail"
  };

  // 2026's 22-car grid (11 teams) advances top 16 from Q1/SQ1, top 10 from Q2/SQ2 into Q3 — six
  // eliminated per phase rather than five, unlike the 20-car field this used to assume.
  var QUALI_CUTOFFS = { QUALIFYING_1: 16, QUALIFYING_2: 10, SPRINT_SHOOTOUT_1: 16, SPRINT_SHOOTOUT_2: 10 };

  function teamBase(teamName) {
    return String(teamName || "").replace(/_\\d+$/, "");
  }

  function teamColor(teamName) {
    var v = TEAM_COLOR_VARS[teamBase(teamName)];
    return v ? "var(" + v + ")" : "var(--team-fallback)";
  }

  function teamSlug(teamName) {
    return TEAM_LOGO_SLUGS[teamBase(teamName)] || null;
  }

  // An unknown team (a game patch adding one before its logo ships) degrades to
  // no image rather than a broken-image icon — the colour bar carries it instead.
  function teamLogoImg(teamName) {
    var slug = teamSlug(teamName);
    if (!slug) return "";
    return '<img class="team-logo" src="/images/team-logos/' + slug + '.png" loading="lazy" alt="" onerror="this.style.display=\\'none\\'">';
  }

  // WCAG relative-luminance threshold, cheap enough to run per dot per poll.
  function contrastColor(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    if (!m) return "#0a0a0d";
    var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
    function lin(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.45 ? "#0a0a0d" : "#f5f5f7";
  }

  function displayEnum(value) {
    if (!value) return "";
    var m = /^UNKNOWN_(\\d+)$/.exec(value);
    if (m) return "Unknown (" + m[1] + ")";
    return value.split("_").map(function (w) { return w.charAt(0) + w.slice(1).toLowerCase(); }).join(" ");
  }

  function parseMs(v) {
    if (v === null || v === undefined) return null;
    var n = typeof v === "number" ? v : Number(v);
    return isFinite(n) ? n : null;
  }

  function formatLapTime(v) {
    var ms = parseMs(v);
    if (ms === null) return "—";
    var minutes = Math.floor(ms / 60000);
    var seconds = Math.floor((ms % 60000) / 1000);
    var millis = Math.floor(ms % 1000);
    return minutes + ":" + String(seconds).padStart(2, "0") + "." + String(millis).padStart(3, "0");
  }

  function formatGap(ms) {
    var n = parseMs(ms);
    if (n === null || n === 0) return "—";
    return "+" + (n / 1000).toFixed(3);
  }

  // Rolls over to h:mm:ss past the hour. Both callers routinely go there — a race
  // runs to a two-hour limit, and the feed stamps events with session_time — and
  // "83:12" reads as a broken clock rather than an hour and 23 minutes.
  function formatClock(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined) return "—";
    var s = Math.max(0, Math.round(totalSeconds));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    return h > 0
      ? h + ":" + String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0")
      : m + ":" + String(sec).padStart(2, "0");
  }

  function tyreClass(visual) {
    switch (visual) {
      case "SOFT": return "soft";
      case "MEDIUM": return "medium";
      case "HARD": return "hard";
      case "INTER": return "inter";
      case "WET": return "wet";
      default: return "unknown";
    }
  }

  function tyreLetter(visual) {
    switch (visual) {
      case "SOFT": return "S";
      case "MEDIUM": return "M";
      case "HARD": return "H";
      case "INTER": return "I";
      case "WET": return "W";
      default: return "?";
    }
  }

  function driverCode(name) {
    return (name || "???").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "???";
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function emptyState() {
    return '<div class="empty">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' +
      '<h1>No Live Session</h1>' +
      '<p>Nothing is currently being tracked. This page updates automatically the moment a practice, qualifying, or race session starts.</p>' +
      '</div>';
  }

  function renderHeader(data) {
    var s = data.session, t = data.track, tl = data.timeline;
    var sessionLabel = displayEnum(s.session_type);
    var trackLabel = t ? (t.display_name + " — " + t.country) : displayEnum(String(s.track_id));
    var stats = "";
    var totalLaps = (tl && tl.total_laps) || s.total_laps;
    if (totalLaps) {
      stats += '<div class="stat"><div class="value">' + (data.currentLap != null ? data.currentLap : "—") +
        " / " + totalLaps + '</div><div class="label">Lap</div></div>';
    }
    if (tl && tl.session_time_left != null) {
      stats += '<div class="stat"><div class="value" id="clock">' + formatClock(tl.session_time_left) +
        '</div><div class="label">Remaining</div></div>';
    }
    var yourRace = data.you ? '<a class="your-race-link" href="/me">Your race →</a>' : "";
    return '<div class="header">' +
      '<div class="header-left">' +
        '<div><span class="live-badge"><span class="dot"></span>LIVE</span></div>' +
        '<div><div class="session-type">' + escapeHtml(sessionLabel) + '</div>' +
        '<div class="track-line">' + escapeHtml(trackLabel) + '</div></div>' +
      '</div>' +
      '<div class="header-right">' + stats + yourRace + '</div>' +
    '</div>';
  }

  function renderStatusStrip(tl) {
    if (!tl) return "";
    var pills = [];
    pills.push('<span class="pill">' + displayEnum(tl.weather_state) + " — Track " + tl.weather_track_temp + "°C / Air " + tl.weather_air_temp + "°C</span>");
    if (tl.safety_car_status && tl.safety_car_status !== "NONE") {
      pills.push('<span class="pill safety">' + displayEnum(tl.safety_car_status) + '</span>');
    }
    if (Array.isArray(tl.marshal_zone_flags) && tl.marshal_zone_flags.some(function (f) { return f === "YELLOW"; })) {
      pills.push('<span class="pill warn">Yellow Flag</span>');
    }
    return '<div class="status-strip">' + pills.join("") + '</div>';
  }

  // Exactly one zone per track straddles the start/finish line, so its end
  // fraction sits *below* its start (Monza: 0.995 -> 0.078). Both helpers unroll
  // that zone onto a 0..2 line; testing "f >= start && f < end" directly would
  // never match it and leave every car pinned to one point for that whole span —
  // 8% of a Monza lap, 14% of a Catalunya one. The zone's path is two subpaths
  // joined at the line and getPointAtLength walks them continuously, so t maps
  // straight through.
  function zoneSpan(zone) {
    return zone.end > zone.start ? zone.end - zone.start : zone.end + 1 - zone.start;
  }

  function zoneOffset(zone, f) {
    return f >= zone.start ? f - zone.start : f + 1 - zone.start;
  }

  // zone.points is a Float32Array of (x, y) pairs sampled every ~2 SVG units at
  // map load. At 22 cars x 60fps, calling getPointAtLength per car per frame is
  // ~1300 layout-forcing geometry calls a second; lerping a precomputed table
  // is not.
  function pointAtFraction(zones, f) {
    if (!zones.length) return null;
    var zone = null;
    for (var i = 0; i < zones.length; i++) {
      if (zoneOffset(zones[i], f) < zoneSpan(zones[i])) { zone = zones[i]; break; }
    }
    // Zone coverage is gapless by construction; park the car on the last zone
    // rather than dropping it off the map if a track's data ever isn't.
    if (!zone) zone = zones[zones.length - 1];
    var t = Math.min(1, Math.max(0, zoneOffset(zone, f) / (zoneSpan(zone) || 1)));
    var idx = t * (zone.n - 1);
    var i0 = Math.floor(idx);
    var i1 = Math.min(zone.n - 1, i0 + 1);
    var frac = idx - i0;
    var pts = zone.points;
    return {
      x: pts[i0 * 2] + (pts[i1 * 2] - pts[i0 * 2]) * frac,
      y: pts[i0 * 2 + 1] + (pts[i1 * 2 + 1] - pts[i0 * 2 + 1]) * frac
    };
  }

  // Only a successful fetch stays in the cache. Caching the failure — which a
  // rejected promise sitting in svgCache amounts to — would disable this
  // circuit's map for the lifetime of the page over one dropped request, and
  // the rejection would take renderDots down with it on every later poll.
  function loadTrackSvg(slug) {
    if (svgCache[slug]) return svgCache[slug];
    var p = fetch("/images/track-layouts/" + slug + ".svg")
      .then(function (r) { return r.ok ? r.text() : null; })
      .catch(function () { return null; })
      .then(function (svgText) {
        if (!svgText) delete svgCache[slug];
        return svgText;
      });
    svgCache[slug] = p;
    return p;
  }

  var mapState = { slug: null, zones: null };
  var mapScale = null;
  var HALF_DOT = 9; // half of .car-dot's 18px width

  function recomputeScale() {
    var svg = document.querySelector(".track-map-wrap svg.layout");
    if (!svg) { mapScale = null; return; }
    var rect = svg.getBoundingClientRect();
    var vb = svg.viewBox.baseVal;
    if (!rect.width || !vb || !vb.width) { mapScale = null; return; }
    mapScale = { scaleX: rect.width / vb.width, scaleY: rect.height / vb.height };
  }

  window.addEventListener("resize", recomputeScale);
  window.addEventListener("orientationchange", recomputeScale);

  // Idempotent: the dashboard re-enters ensureTrackMap on every 3s poll, and
  // rewriting identical markup each time would restart the message's layout.
  function showNoMap(container) {
    if (!container.querySelector(".no-map")) {
      container.innerHTML = '<div class="no-map">Track map unavailable for this circuit.</div>';
    }
    mapState = { slug: null, zones: null };
    mapScale = null;
  }

  var ZONE_SAMPLE_STEP = 2; // SVG units between lookup-table samples

  function buildZoneLookup(el) {
    var len = el.getTotalLength();
    var n = Math.max(2, Math.ceil(len / ZONE_SAMPLE_STEP) + 1);
    var points = new Float32Array(n * 2);
    for (var i = 0; i < n; i++) {
      var p = el.getPointAtLength((i / (n - 1)) * len);
      points[i * 2] = p.x;
      points[i * 2 + 1] = p.y;
    }
    return {
      el: el,
      start: parseFloat(el.dataset.start),
      end: parseFloat(el.dataset.end),
      len: len,
      points: points,
      n: n
    };
  }

  function ensureTrackMap(container, track) {
    var slug = track ? TRACK_SLUGS[track.name] : null;
    if (!slug) {
      showNoMap(container);
      return Promise.resolve();
    }
    // Checking the DOM, not just the cached slug: render() rebuilds the whole
    // shell whenever session_uid changes, which hands us a fresh empty #map. On
    // the usual Practice -> Quali -> Race progression the slug is unchanged, so
    // a slug-only guard would skip the re-injection and leave the map blank for
    // every session after the first.
    if (mapState.slug === slug && container.querySelector("svg.layout")) return Promise.resolve();
    return loadTrackSvg(slug).then(function (svgText) {
      if (!svgText) {
        showNoMap(container);
        return;
      }
      // Drop the SVG's own <style> block — inline in an HTML document its rules
      // are global, not scoped to the SVG. The equivalents live in this page's
      // stylesheet under .track-map-wrap.
      container.innerHTML = svgText
        .replace(/<style>[\\s\\S]*?<\\/style>/, "")
        .replace("<svg ", '<svg class="layout" ');
      var svg = container.querySelector("svg.layout");
      var paths = Array.prototype.slice.call(svg.querySelectorAll("path.zone"));
      var zones = paths.map(buildZoneLookup).sort(function (a, b) { return a.start - b.start; });
      mapState = { slug: slug, zones: zones };
      recomputeScale();
    });
  }

  // Per-driver interpolation state, keyed by user_id. Populated from both the
  // 3s /api/live poll (bootstrap + fallback) and the 1s /api/positions poll.
  var positionState = {};
  var driverMeta = {};
  var trackLength = null;

  var EASE_MS = 250;
  var STALE_MS = 2500; // ~2.5x the 1s position poll interval
  var FLASHBACK_JUMP_M = 200;

  // Shortest signed delta from "from" to "to" on a circular track of length
  // trackLen — without this a lap-line crossing (dist wraps trackLen -> 0)
  // would ease the "long way round" instead of across the line.
  function shortestDelta(from, to, trackLen) {
    var raw = to - from;
    if (!trackLen) return raw;
    var d = ((raw % trackLen) + trackLen * 1.5) % trackLen - trackLen / 2;
    return d;
  }

  function ingestPositions(list, now) {
    list.forEach(function (sample) {
      if (!driverMeta[sample.user_id]) return; // not in meta yet — wait for the next full poll
      var frozen = sample.result_status === "RETIRED" ||
        sample.result_status === "DISQUALIFIED" ||
        sample.result_status === "DID_NOT_FINISH" ||
        sample.pit_status === "IN_PIT_AREA";
      var speedMps = sample.speed != null && sample.speed > 0 ? sample.speed / 3.6 : 0;
      var dist = sample.lap_distance;
      var prior = positionState[sample.user_id];

      if (dist == null) {
        if (prior) { prior.frozen = true; prior.position = sample.position; }
        return;
      }

      if (!prior) {
        positionState[sample.user_id] = {
          dist: dist, speedMps: speedMps, sampleAt: now,
          renderedDist: dist, frozen: frozen, position: sample.position
        };
        return;
      }

      var delta = shortestDelta(prior.dist, dist, trackLength);
      var flashback = delta < -FLASHBACK_JUMP_M;

      prior.dist = dist;
      prior.speedMps = speedMps;
      prior.sampleAt = now;
      prior.frozen = frozen;
      prior.position = sample.position;
      if (flashback) prior.renderedDist = dist;
    });
  }

  function renderDots() {
    var container = document.getElementById("map");
    if (!container) return;
    var svg = container.querySelector("svg.layout");
    if (!svg || !mapState.zones || !mapScale) return;

    var existing = {};
    Array.prototype.forEach.call(container.querySelectorAll(".car-dot"), function (el) {
      existing[el.dataset.userId] = el;
    });

    Object.keys(positionState).forEach(function (uid) {
      var st = positionState[uid];
      var meta = driverMeta[uid];
      if (!meta) return;
      var f = trackLength ? (((st.renderedDist / trackLength) % 1) + 1) % 1 : null;
      var pt = f === null ? null : pointAtFraction(mapState.zones, f);
      var el = existing[uid];
      if (!el) {
        el = document.createElement("div");
        el.className = "car-dot";
        el.dataset.userId = uid;
        container.appendChild(el);
      } else {
        delete existing[uid];
      }
      el.style.background = teamColor(meta.team_name);
      el.style.color = contrastColor(TEAM_COLOR_HEX[teamBase(meta.team_name)]);
      el.title = meta.driver_name + " — P" + (st.position != null ? st.position : "—");
      el.textContent = meta.race_number != null ? String(meta.race_number) : "";
      if (pt) {
        el.style.display = "grid";
        el.style.transform = "translate3d(" + (pt.x * mapScale.scaleX - HALF_DOT) + "px," +
          (pt.y * mapScale.scaleY - HALF_DOT) + "px,0)";
      } else {
        el.style.display = "none";
      }
    });

    Object.keys(existing).forEach(function (id) { existing[id].remove(); });
  }

  var rafId = null;
  var lastFrameTs = null;

  function tickMotion(now) {
    var dt = lastFrameTs != null ? now - lastFrameTs : 16;
    lastFrameTs = now;

    Object.keys(positionState).forEach(function (uid) {
      var st = positionState[uid];
      var stale = now - st.sampleAt > STALE_MS;
      var target = st.frozen || stale || !st.speedMps
        ? st.dist
        : st.dist + st.speedMps * ((now - st.sampleAt) / 1000);
      var delta = shortestDelta(st.renderedDist, target, trackLength);
      var ease = 1 - Math.exp(-dt / EASE_MS);
      var rendered = st.renderedDist + delta * ease;
      st.renderedDist = trackLength ? ((rendered % trackLength) + trackLength) % trackLength : rendered;
    });

    renderDots();
    rafId = requestAnimationFrame(tickMotion);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!rafId) {
      lastFrameTs = null;
      rafId = requestAnimationFrame(tickMotion);
    }
  });

  var POSITIONS_POLL_MS = 1000;
  var positionsInFlight = false;

  function pollPositions() {
    if (positionsInFlight) {
      setTimeout(pollPositions, POSITIONS_POLL_MS);
      return;
    }
    positionsInFlight = true;
    fetch("/api/positions")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.live && data.sessionUid === lastSessionUid && Array.isArray(data.positions)) {
          ingestPositions(data.positions, performance.now());
        }
      })
      .catch(function () {})
      .then(function () {
        positionsInFlight = false;
        setTimeout(pollPositions, POSITIONS_POLL_MS);
      });
  }

  function renderLeaderboard(data) {
    var drivers = data.drivers.slice();
    var sessionFastest = null;
    drivers.forEach(function (d) {
      var ms = parseMs(d.best_lap_time_ms);
      if (ms !== null && (sessionFastest === null || ms < sessionFastest)) sessionFastest = ms;
    });

    var cutoff = QUALI_CUTOFFS[data.session.session_type];
    var rows = "";
    drivers.forEach(function (d, i) {
      if (cutoff && i === cutoff && drivers.length > cutoff) {
        rows += '<tr class="cutoff-row"><td colspan="7"><span class="cutoff-label">CUTOFF — TOP ' + cutoff + ' ADVANCE</span></td></tr>';
      }

      var retired = d.result_status === "RETIRED" || d.result_status === "DISQUALIFIED" || d.result_status === "DID_NOT_FINISH";
      var lastMs = parseMs(d.last_lap_time_ms);
      var bestMs = parseMs(d.best_lap_time_ms);
      var lapClass = "lap-time";
      if (sessionFastest !== null && lastMs === sessionFastest) lapClass += " session-fastest";
      else if (bestMs !== null && lastMs === bestMs) lapClass += " personal-best";

      var badges = "";
      if (d.pit_status === "PITTING" || d.pit_status === "IN_PIT_AREA") badges += '<span class="badge pit">PIT</span> ';
      if (d.overtake_active) badges += '<span class="badge boost">OVERTAKE</span> ';
      if (d.driver_status === "OUT_LAP") badges += '<span class="badge out">OUT</span> ';
      if (retired) badges += '<span class="badge out">' + displayEnum(d.result_status) + '</span> ';

      rows += '<tr class="' + (retired ? "retired" : "") + '">' +
        '<td class="pos">' + (d.position != null ? d.position : "—") + '</td>' +
        '<td><div class="driver-cell"><span class="team-bar" style="background:' + teamColor(d.team_name) + '"></span>' +
          teamLogoImg(d.team_name) +
          '<span class="driver-name">' + escapeHtml(d.driver_name) + '</span>' +
          '<span class="driver-code">' + escapeHtml(driverCode(d.driver_name)) + '</span>' +
          '<span class="num-tag">#' + d.race_number + '</span></div></td>' +
        '<td class="mono">' + formatGap(d.gap_to_leader_ms) + '</td>' +
        '<td class="mono col-int">' + formatGap(d.gap_to_car_ahead_ms) + '</td>' +
        '<td class="mono col-lastlap ' + lapClass + '">' + formatLapTime(d.last_lap_time_ms) + '</td>' +
        '<td><span class="tyre ' + tyreClass(d.visual_tyre_compound) + '">' + tyreLetter(d.visual_tyre_compound) +
          '</span> <span class="mono">' + (d.tyres_age_laps != null ? d.tyres_age_laps : "—") + '</span></td>' +
        '<td>' + badges + '</td>' +
      '</tr>';
    });

    return '<div class="panel">' +
      '<h2>Leaderboard</h2>' +
      '<div class="board-wrap"><table class="board"><thead><tr>' +
      '<th>Pos</th><th>Driver</th><th>Gap</th><th class="col-int">Int</th><th class="col-lastlap">Last Lap</th><th>Tyre</th><th></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '</div>';
  }

  function renderFeed(feed) {
    if (!feed.length) {
      return '<div class="panel feed"><h2>Race Director</h2><div class="feed-empty">No events yet.</div></div>';
    }
    var items = feed.map(function (item) {
      return '<li><span class="feed-icon ' + item.kind + '">' + (ICONS[item.icon] || "") + '</span>' +
        '<span class="feed-time">' + formatClock(item.sessionTime) + '</span>' +
        '<span class="feed-message">' + escapeHtml(item.message) + '</span></li>';
    }).join("");
    return '<div class="panel feed"><h2>Race Director</h2><ul class="feed-list">' + items + '</ul></div>';
  }

  var lastSessionUid = null;
  var clockAnchor = null;

  function render(data) {
    if (!data.live || !data.session) {
      app.innerHTML = emptyState();
      lastSessionUid = null;
      clockAnchor = null;
      positionState = {};
      driverMeta = {};
      trackLength = null;
      return;
    }

    if (data.session.session_uid !== lastSessionUid) {
      app.innerHTML =
        '<div class="dashboard">' +
          '<div id="header"></div>' +
          '<div id="status"></div>' +
          '<div class="grid">' +
            '<div class="panel"><h2>Track Map</h2><div class="track-map-wrap" id="map"></div></div>' +
            '<div id="board"></div>' +
            '<div id="feed"></div>' +
          '</div>' +
        '</div>';
      lastSessionUid = data.session.session_uid;
      positionState = {};
    }

    driverMeta = {};
    data.drivers.forEach(function (d) {
      driverMeta[d.user_id] = { race_number: d.race_number, team_name: d.team_name, driver_name: d.driver_name };
    });
    trackLength = data.track ? data.track.track_length : null;
    ingestPositions(data.drivers, performance.now());

    if (data.timeline && data.timeline.session_time_left != null) {
      clockAnchor = { valueSec: data.timeline.session_time_left, atMs: Date.now(), paused: !!data.timeline.game_paused };
    } else {
      clockAnchor = null;
    }

    document.getElementById("header").innerHTML = renderHeader(data);
    document.getElementById("status").innerHTML = renderStatusStrip(data.timeline);
    document.getElementById("board").innerHTML = renderLeaderboard(data);
    document.getElementById("feed").innerHTML = renderFeed(data.feed);

    var mapContainer = document.getElementById("map");
    ensureTrackMap(mapContainer, data.track).then(renderDots);
  }

  // render() rewrites #header wholesale each poll, which would destroy a
  // cached node — re-resolve #clock by id on every tick instead.
  setInterval(function () {
    if (!clockAnchor || clockAnchor.paused) return;
    var el = document.getElementById("clock");
    if (!el) return;
    var elapsed = (Date.now() - clockAnchor.atMs) / 1000;
    el.textContent = formatClock(Math.max(0, clockAnchor.valueSec - elapsed));
  }, 250);

  function poll() {
    fetch("/api/live")
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function () {
        if (!lastSessionUid) app.innerHTML = emptyState();
      })
      .then(function () { setTimeout(poll, POLL_MS); });
  }

  poll();
  pollPositions();
  rafId = requestAnimationFrame(tickMotion);
})();
`;
