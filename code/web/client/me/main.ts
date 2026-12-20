import type { MeResponse } from "../../shared/api";
import type { BoardRow } from "../../shared/board";
import {
  backLink,
  banner,
  battle,
  battleRow,
  button,
  buttonLink,
  emptyState,
  identity,
  mutedText,
  note,
  panel,
  stat,
  statGrid,
  tyre,
  tyreButton,
  tyreCompound,
  tyreRow,
  tyreWear,
} from "../../ui/components";
import { formatClock, formatGap, formatLapTime } from "../shared/format";
import { ClockAnchor, startPolling } from "../shared/poll";
import { groupTyreSets, tyreTip } from "../shared/tyres";
import { initTips, syncTip } from "../shared/tip";
import { reconcile, type KeyedItem } from "../shared/keyed";
import { eliminatedMessage, gapTrend, penaltySummary, pushHistory, retiredDetail, retiredMessage, TREND_GLYPH } from "./view";

const app = document.getElementById("app")!;
const clock = new ClockAnchor();
const history = new Map<number, number[]>();
let last: MeResponse | null = null;

function gate(heading: string, message: string, actions: string[] = []): string {
  return emptyState({ heading, message, actions: [...actions, buttonLink({ href: "/", label: "Back to dashboard", variant: "plain" })] });
}

function identityHtml(d: MeResponse): string {
  const me = d.me!;
  const stats: string[] = [];
  if (d.kind === "race" && d.totalLaps) {
    stats.push(stat({ value: `${me.current_lap_num ?? "—"} / ${d.totalLaps}`, label: "Lap" }));
  } else if (d.timeline?.session_time_left != null) {
    stats.push(stat({ value: "—", label: "Time left", clock: true }));
  }
  const penalties = penaltySummary(me);
  if (penalties) stats.push(stat({ value: penalties, label: "Stewards" }));
  return identity({
    team: me.team_name,
    driver: me.driver_name,
    position: me.position != null ? `P${me.position}` : "—",
    raceNumber: me.race_number,
    teamName: me.team_display_name,
    inPits: d.meState === "pit",
    stats,
  });
}

function trackGap(id: number, ms: number | null): string {
  const h = pushHistory(history.get(id), ms);
  history.set(id, h);
  return TREND_GLYPH[gapTrend(h)];
}

function tyreOf(row: BoardRow): string {
  if (row.visual_tyre_compound == null) return "";
  return tyreButton({
    compound: tyreCompound(row.visual_tyre_compound),
    tip: tyreTip(row.visual_tyre_compound, row.tyres_age_laps, row.num_pit_stops),
  });
}

function rivalRow(row: BoardRow | null, gapMs: number | null): string {
  if (!row) return "";
  return battleRow({
    team: row.team_name,
    driver: row.driver_name,
    tyre: tyreOf(row),
    gap: formatGap(gapMs),
    trend: trackGap(row.user_id, gapMs),
    close: gapMs != null && gapMs > 0 && gapMs < 1000,
  });
}

function battleHtml(d: MeResponse): string {
  const me = d.me!;
  const rows = [
    rivalRow(d.ahead ?? null, me.gap_ahead_ms),
    battleRow({ team: me.team_name, driver: me.driver_name, you: true, tyre: tyreOf(me), boost: !!me.overtake_active }),
    rivalRow(d.behind ?? null, d.behind?.gap_ahead_ms ?? null),
  ];
  return panel({ title: "Battle", body: battle({ rows }) });
}

function withheld(title: string, what: string): string {
  return panel({
    title,
    body: mutedText({
      tag: "div",
      text: `Your Telemetry is set to Restricted, so the game doesn’t share ${what}.`,
      hint: "Switch it to Public in the game’s telemetry settings to turn this panel on.",
    }),
  });
}

function waiting(title: string): string {
  return panel({ title, body: mutedText({ tag: "div", text: "Waiting for data…" }) });
}

function tyreSetsHtml(d: MeResponse): string {
  if (!d.telemetryPublic) return withheld("Tyre sets", "tyre-set data");
  const sets = d.tyreSets ?? [];
  if (!sets.length) return waiting("Tyre sets");

  const snapshotLap = sets[0].lap_number;
  const stale = d.currentLap != null && d.currentLap - snapshotLap > 1;
  const rows = groupTyreSets(sets)
    .map((g) =>
      tyreRow({
        tyre: tyre({ compound: tyreCompound(g.visual_compound) }),
        count: g.count,
        wear: g.fitted || g.wear > 0 ? `${g.wear}%` : "new",
        remaining: `${g.life_span} laps left`,
        fitted: g.fitted,
      })
    )
    .join("");
  return panel({ title: "Tyre sets", aside: note({ text: `updated lap ${snapshotLap}`, dim: stale }), body: rows });
}

function tyresNowHtml(d: MeResponse): string {
  if (!d.telemetryPublic) return withheld("Tyres now", "wear data");
  const w = d.damage;
  if (!w) return waiting("Tyres now");
  const corners = [
    { label: "FL", wear: w.tyres_wear_fl },
    { label: "FR", wear: w.tyres_wear_fr },
    { label: "RL", wear: w.tyres_wear_rl },
    { label: "RR", wear: w.tyres_wear_rr },
  ];
  return panel({ title: "Tyres now", body: tyreWear({ corners }) });
}

function resultHtml(d: MeResponse, heading: string): string {
  const me = d.me!;
  const r = d.result;
  const position = r?.position ?? me.position;
  const grid = r?.grid_position ?? me.grid_position;
  const cell = (value: string, label: string) => stat({ value, label, align: "start" });
  const items: string[] = [];
  items.push(cell(position != null ? `P${position}` : "—", "Result"));
  if (d.kind === "race" && grid) items.push(cell(`P${grid} → ${position != null ? `P${position}` : "—"}`, "Grid → finish"));
  items.push(cell(formatLapTime(r?.best_lap_time_ms ?? me.best_lap_time_ms), "Best lap"));
  if (d.kind === "race") items.push(cell(String(r?.num_pit_stops ?? me.num_pit_stops ?? "—"), "Pit stops"));
  const pen = r?.penalties_seconds ?? me.penalties_seconds;
  if (pen) items.push(cell(`+${pen}s`, "Penalties"));
  const provisional = d.resultSource === "provisional" || d.resultSource === "derived" ? note({ text: "Provisional" }) : "";
  return panel({ title: heading, aside: provisional, body: statGrid({ stats: items }) });
}

function gateHtml(d: MeResponse): string | null {
  if (d.state === "none" || d.error) {
    return gate(
      d.error ? "Can’t reach the live feed" : "No session right now",
      d.error ?? "Your race shows up here as soon as a session you’re in starts.",
      d.error ? [button({ label: "Try again", data: { retry: "" } })] : []
    );
  }
  if (!d.resolved) {
    return gate("Not sure which car is yours", "We couldn’t confidently match your Discord account to a driver in this session.");
  }
  if (d.meState === "eliminated") {
    return gate(eliminatedMessage(d.eliminated), "You’re not running in this segment. The board shows who is still on track.");
  }
  if (!d.me || d.meState === "waiting") {
    return gate(
      `Waiting for ${d.driverName ?? "your car"}`,
      "Your car shows up here once it is out on track — after lights out in a race."
    );
  }
  return null;
}

/** Each panel is its own keyed node, so a poll only rewrites panels whose markup changed. */
function panels(d: MeResponse): KeyedItem[] {
  const back = { key: "back", html: backLink({ href: "/", label: "Dashboard" }) };
  const item = (key: string, html: string): KeyedItem => ({ key, html });
  const half = (key: string, html: string): KeyedItem => ({ key, html, className: "page__half" });

  switch (d.meState) {
    case "retired":
      return [
        back,
        item("identity", identityHtml(d)),
        item(
          "banner",
          panel({
            body: banner({
              heading: retiredMessage(d.me!),
              message: retiredDetail(d.kind, d.result?.position),
              action: buttonLink({ href: "/", label: "Follow the race →" }),
            }),
          })
        ),
      ];
    case "finished":
      return [back, item("identity", identityHtml(d)), item("result", resultHtml(d, "You took the flag"))];
    case "ended":
      return [
        back,
        item("identity", identityHtml(d)),
        item("result", resultHtml(d, "Result")),
        item("cta", buttonLink({ href: "/", label: "See the full classification →" })),
      ];
    default:
      return [
        back,
        item("identity", identityHtml(d)),
        item("battle", battleHtml(d)),
        half("tyresets", tyreSetsHtml(d)),
        half("tyresnow", tyresNowHtml(d)),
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
  let view = app.querySelector<HTMLElement>(".page--personal");
  if (!view) {
    app.innerHTML = '<div class="page page--personal"></div>';
    view = app.querySelector<HTMLElement>(".page--personal")!;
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
