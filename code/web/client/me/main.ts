import type { MeResponse } from "../../shared/api";
import type { BoardRow } from "../../shared/board";
import { escapeHtml, formatClock, formatGap, formatLapTime } from "../shared/format";
import { ClockAnchor, startPolling } from "../shared/poll";
import { teamColor, teamLogoHtml, teamTextColor } from "../shared/teams";
import { groupTyreSets, tyreIconHtml, tyreTip } from "../shared/tyres";
import { initTips, syncTip } from "../shared/tip";
import { reconcile, type KeyedItem } from "../shared/keyed";
import { eliminatedMessage, gapTrend, penaltySummary, pushHistory, retiredDetail, retiredMessage, TREND_GLYPH, wearColor } from "./view";

const app = document.getElementById("app")!;
const clock = new ClockAnchor();
const history = new Map<number, number[]>();
let last: MeResponse | null = null;

function gate(title: string, body: string, extra = ""): string {
  return `<div class="empty"><h1>${title}</h1><p>${body}</p>${extra}<a class="link" href="/">Back to dashboard</a></div>`;
}

function identityHtml(d: MeResponse): string {
  const me = d.me!;
  const stats: string[] = [];
  if (d.kind === "race" && d.totalLaps) {
    stats.push(stat(`${me.current_lap_num ?? "—"} / ${d.totalLaps}`, "Lap"));
  } else if (d.timeline?.session_time_left != null) {
    stats.push(`<div class="stat"><div class="value mono" data-clock>—</div><div class="label">Time left</div></div>`);
  }
  const penalties = penaltySummary(me);
  if (penalties) stats.push(stat(penalties, "Stewards"));
  return (
    `<div class="panel identity">` +
    `<div class="identity-left"><span class="team-bar" style="background:${teamColor(me.team_name)}"></span>${teamLogoHtml(me.team_name)}` +
    `<div><div class="identity-name"><span class="mono">${me.position != null ? `P${me.position}` : "—"}</span> · ${escapeHtml(me.driver_name)}</div>` +
    `<div class="identity-sub">#${me.race_number} · ${escapeHtml(me.team_display_name)}${d.meState === "pit" ? ' · <span class="status pit">IN THE PITS</span>' : ""}</div></div></div>` +
    `<div class="identity-stats">${stats.join("")}</div></div>`
  );
}

function stat(value: string, label: string): string {
  return `<div class="stat"><div class="value mono">${escapeHtml(value)}</div><div class="label">${label}</div></div>`;
}

function trackGap(id: number, ms: number | null): string {
  const h = pushHistory(history.get(id), ms);
  history.set(id, h);
  return TREND_GLYPH[gapTrend(h)];
}

function battleRow(row: BoardRow | null, gapMs: number | null, kind: "ahead" | "behind", you: boolean): string {
  if (!row) return "";
  const close = !you && gapMs != null && gapMs > 0 && gapMs < 1000;
  const tyre =
    row.visual_tyre_compound != null
      ? `<button type="button" class="tyre-btn" data-tip="${escapeHtml(tyreTip(row.visual_tyre_compound, row.tyres_age_laps, row.num_pit_stops))}">${tyreIconHtml(row.visual_tyre_compound)}</button>`
      : "";
  const trend = you ? "" : trackGap(row.user_id, gapMs);
  return (
    `<div class="battle-row ${kind}${close ? " close" : ""}"><span class="team-bar" style="background:${teamColor(row.team_name)}"></span>` +
    `<span class="battle-name" style="color:${teamTextColor(row.team_name)}">${escapeHtml(row.driver_name)}</span>${tyre}` +
    `<span class="battle-gap mono${close ? " close" : ""}">${you ? "" : formatGap(gapMs)} <span class="trend">${trend}</span></span></div>`
  );
}

function battleHtml(d: MeResponse): string {
  const me = d.me!;
  const youTyre =
    me.visual_tyre_compound != null
      ? `<button type="button" class="tyre-btn" data-tip="${escapeHtml(tyreTip(me.visual_tyre_compound, me.tyres_age_laps, me.num_pit_stops))}">${tyreIconHtml(me.visual_tyre_compound)}</button>`
      : "";
  const boost = me.overtake_active ? '<span class="status overtake">BOOST</span>' : "";
  const rows =
    battleRow(d.ahead ?? null, me.gap_ahead_ms, "ahead", false) +
    `<div class="battle-row you"><span class="team-bar" style="background:${teamColor(me.team_name)}"></span><span class="battle-name">${escapeHtml(me.driver_name)} <span class="muted">(you)</span></span>${youTyre}${boost}</div>` +
    battleRow(d.behind ?? null, d.behind?.gap_ahead_ms ?? null, "behind", false);
  return `<section class="panel"><h2>Battle</h2><div class="battle">${rows}</div></section>`;
}

function withheld(title: string, what: string): string {
  return `<section class="panel"><h2>${title}</h2><div class="muted">Your Telemetry is set to Restricted, so the game doesn’t share ${what}.<span class="hint">Switch it to Public in the game’s telemetry settings to turn this panel on.</span></div></section>`;
}

function tyreSetsHtml(d: MeResponse): string {
  if (!d.telemetryPublic) return withheld("Tyre sets", "tyre-set data");
  const sets = d.tyreSets ?? [];
  if (!sets.length) return `<section class="panel"><h2>Tyre sets</h2><div class="muted">Waiting for data…</div></section>`;

  const snapshotLap = sets[0].lap_number;
  const stale = d.currentLap != null && d.currentLap - snapshotLap > 1;
  const rows = groupTyreSets(sets)
    .map((g) => {
      const wear = g.fitted || g.wear > 0 ? `${g.wear}%` : "new";
      const count = g.count > 1 ? `<span class="count">×${g.count}</span>` : "";
      return (
        `<div class="tyre-row${g.fitted ? " fitted" : ""}"><span>${tyreIconHtml(g.visual_compound)}${count}</span>` +
        `<span class="mono wear">${wear}</span><span class="mono">${g.life_span} laps left</span><span class="fit">${g.fitted ? "Fitted" : ""}</span></div>`
      );
    })
    .join("");
  return `<section class="panel"><div class="panel-head"><h2>Tyre sets</h2><span class="note${stale ? " dim" : ""}">updated lap ${snapshotLap}</span></div>${rows}</section>`;
}

function tyresNowHtml(d: MeResponse): string {
  if (!d.telemetryPublic) return withheld("Tyres now", "wear data");
  const w = d.damage;
  if (!w) return `<section class="panel"><h2>Tyres now</h2><div class="muted">Waiting for data…</div></section>`;
  const corner = (label: string, v: number | null) =>
    `<div class="corner" style="background:${wearColor(v)}"><span class="label">${label}</span><span class="mono">${v != null ? `${v.toFixed(1)}%` : "—"}</span></div>`;
  return `<section class="panel"><h2>Tyres now</h2><div class="car-diagram">${corner("FL", w.tyres_wear_fl)}${corner("FR", w.tyres_wear_fr)}${corner("RL", w.tyres_wear_rl)}${corner("RR", w.tyres_wear_rr)}</div></section>`;
}

function resultHtml(d: MeResponse, heading: string): string {
  const me = d.me!;
  const r = d.result;
  const position = r?.position ?? me.position;
  const grid = r?.grid_position ?? me.grid_position;
  const items: string[] = [];
  items.push(stat(position != null ? `P${position}` : "—", "Result"));
  if (d.kind === "race" && grid) items.push(stat(`P${grid} → ${position != null ? `P${position}` : "—"}`, "Grid → finish"));
  items.push(stat(formatLapTime(r?.best_lap_time_ms ?? me.best_lap_time_ms), "Best lap"));
  if (d.kind === "race") items.push(stat(String(r?.num_pit_stops ?? me.num_pit_stops ?? "—"), "Pit stops"));
  const pen = r?.penalties_seconds ?? me.penalties_seconds;
  if (pen) items.push(stat(`+${pen}s`, "Penalties"));
  const provisional = d.resultSource === "provisional" || d.resultSource === "derived" ? '<span class="note">Provisional</span>' : "";
  return `<section class="panel result"><div class="panel-head"><h2>${heading}</h2>${provisional}</div><div class="result-grid">${items.join("")}</div></section>`;
}

function gateHtml(d: MeResponse): string | null {
  if (d.state === "none" || d.error) {
    return gate(
      d.error ? "Can’t reach the live feed" : "No session right now",
      d.error ? escapeHtml(d.error) : "Your race shows up here as soon as a session you’re in starts.",
      d.error ? '<button type="button" class="retry" data-retry>Try again</button>' : ""
    );
  }
  if (!d.resolved) {
    return gate("Not sure which car is yours", "We couldn’t confidently match your Discord account to a driver in this session.");
  }
  if (d.meState === "eliminated") {
    return gate(escapeHtml(eliminatedMessage(d.eliminated)), "You’re not running in this segment. The board shows who is still on track.");
  }
  if (!d.me || d.meState === "waiting") {
    return gate(
      `Waiting for ${escapeHtml(d.driverName ?? "your car")}`,
      "Your car shows up here once it is out on track — after lights out in a race."
    );
  }
  return null;
}

/** Each panel is its own keyed node, so a poll only rewrites panels whose markup changed. */
function panels(d: MeResponse): KeyedItem[] {
  const back = { key: "back", html: '<a class="back-link" href="/">← Dashboard</a>' };
  const panel = (key: string, html: string): KeyedItem => ({ key, html });

  switch (d.meState) {
    case "retired":
      return [
        back,
        panel("identity", identityHtml(d)),
        panel(
          "banner",
          `<section class="panel banner"><h2>${escapeHtml(retiredMessage(d.me!))}</h2><p class="muted">${retiredDetail(d.kind, d.result?.position)}</p><a class="cta" href="/">Follow the race →</a></section>`
        ),
      ];
    case "finished":
      return [back, panel("identity", identityHtml(d)), panel("result", resultHtml(d, "You took the flag"))];
    case "ended":
      return [
        back,
        panel("identity", identityHtml(d)),
        panel("result", resultHtml(d, "Result")),
        panel("cta", '<a class="cta" href="/">See the full classification →</a>'),
      ];
    default:
      return [
        back,
        panel("identity", identityHtml(d)),
        panel("battle", battleHtml(d)),
        panel("tyresets", tyreSetsHtml(d)),
        panel("tyresnow", tyresNowHtml(d)),
      ];
  }
}

function render(d: MeResponse): void {
  last = d;
  const gated = gateHtml(d);
  if (gated !== null) {
    app.innerHTML = gated;
    return;
  }

  clock.set(d.timeline?.session_time_left, d.timeline?.game_paused);
  let view = app.querySelector<HTMLElement>(".view");
  if (!view) {
    app.innerHTML = '<div class="view"></div>';
    view = app.querySelector<HTMLElement>(".view")!;
  }
  reconcile(view, panels(d));
  syncTip();
}

app.addEventListener("click", (e) => {
  if ((e.target as Element).closest("[data-retry]")) poller.refresh();
});

setInterval(() => {
  const v = clock.current();
  document.querySelectorAll<HTMLElement>("[data-clock]").forEach((el) => {
    el.textContent = v === null ? "—" : formatClock(v);
  });
}, 250);

initTips();

const poller = startPolling<MeResponse>({
  url: "/api/me",
  intervalMs: 3000,
  onData: render,
  onError: (failures) => {
    if (!last || failures >= 3) render({ state: "none", error: "The connection dropped. This page will keep trying." });
  },
});
