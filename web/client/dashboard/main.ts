import type { LiveResponse, PositionsResponse } from "../../shared/api";
import { escapeHtml, formatClock } from "../shared/format";
import { reconcile } from "../shared/keyed";
import { ClockAnchor, startPolling } from "../shared/poll";
import { initTips, syncTip } from "../shared/tip";
import { boardItems, classificationItems } from "./boardRows";
import { defaultGapMode, gapHeading, type GapMode } from "./boardView";
import { feedHtml, type FeedFilter } from "./feed";
import { headerHtml, statusFor, stickyHtml, trackStatusHtml } from "./header";
import { TrackMap } from "./map";

const GAP_KEY = "f1.gapMode";
const FILTER_KEY = "f1.feedFilter";

const app = document.getElementById("app")!;
const clock = new ClockAnchor();

let sessionUid: string | null = null;
let map: TrackMap | null = null;
let last: LiveResponse | null = null;
let gapMode: GapMode | null = readStored<GapMode>(GAP_KEY, ["interval", "leader"]);
let feedFilter: FeedFilter = readStored<FeedFilter>(FILTER_KEY, ["all", "stewarding", "race-control"]) ?? "all";
let feedExpanded = false;
let observer: IntersectionObserver | null = null;

function readStored<T extends string>(key: string, allowed: readonly T[]): T | null {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : null;
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice just doesn't persist */
  }
}

function skeleton(): string {
  const rows = Array.from({ length: 10 }, () => '<div class="skeleton-row"></div>').join("");
  return `<div class="page"><div class="header skeleton-header"></div><div class="layout"><section class="panel">${rows}</section></div></div>`;
}

function emptyHtml(error: string | null): string {
  const retry = error ? '<button type="button" class="retry" data-retry>Try again</button>' : "";
  const title = error ? "Can’t reach the live feed" : "No session right now";
  const body = error
    ? escapeHtml(error)
    : "Nothing is being tracked at the moment. This page updates by itself the moment a practice, qualifying or race session starts.";
  return `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h1>${title}</h1><p>${body}</p>${retry}</div>`;
}

function shell(): string {
  return `<div class="page">
  <div id="sticky" class="sticky-bar" hidden></div>
  <header id="header" class="header"></header>
  <div id="trackstatus"></div>
  <div class="layout">
    <section class="panel board-panel">
      <div class="panel-head"><h2 id="board-title">Leaderboard</h2><span id="board-note" class="note"></span></div>
      <div id="board" class="board"><div id="board-head" class="row head"></div><div id="rows" class="rows"></div></div>
    </section>
    <div class="side">
      <section class="panel"><h2>Track map</h2><div id="map" class="track-map-wrap"></div></section>
      <section class="panel feed-panel" id="feed"></section>
    </div>
  </div>
</div>`;
}

function boardHead(kind: string, final: boolean, mode: GapMode): string {
  const gapBtn = `<button type="button" class="gap-toggle" data-gap-toggle aria-label="Switch gap column">${gapHeading(kind as "race", mode)} ⇄</button>`;
  const h = (cls: string, text: string) => `<span class="${cls}">${text}</span>`;
  if (final) {
    return kind === "race"
      ? h("c-pos", "POS") + h("", "DRIVER") + h("c-gap", "TIME / GAP") + h("c-last desk", "LAPS") + h("c-best desk", "BEST") + h("c-pits desk", "PITS") + h("c-grid desk", "±") + h("c-status", "")
      : h("c-pos", "POS") + h("", "DRIVER") + h("c-best", "BEST") + h("c-gap", "GAP P1") + h("c-status", "");
  }
  return kind === "race"
    ? h("c-pos", "POS") + h("", "DRIVER") + h("c-gap", gapBtn) + h("c-last desk", "LAST") + h("c-best desk", "BEST") + h("c-pits desk", "PITS") + h("c-grid desk", "±") + h("c-tyre", '<span class="desk">TYRE</span>') + h("c-status", "")
    : h("c-pos", "POS") + h("", "DRIVER") + h("c-best", "BEST") + h("c-gap", gapBtn) + h("c-last desk", "LAST") + h("c-tyre", '<span class="desk">TYRE</span>') + h("c-status", "");
}

function renderStickyObserver(): void {
  observer?.disconnect();
  const header = document.getElementById("header");
  const sticky = document.getElementById("sticky");
  if (!header || !sticky || !("IntersectionObserver" in window)) return;
  observer = new IntersectionObserver(([entry]) => {
    sticky.hidden = entry.isIntersecting;
  });
  observer.observe(header);
}

function render(data: LiveResponse): void {
  if (data.state === "none" || !data.session || !data.board) {
    app.innerHTML = emptyHtml(data.error ?? null);
    sessionUid = null;
    map?.destroy();
    map = null;
    clock.set(null, false);
    return;
  }

  const kind = data.kind!;
  const key = `${data.session.session_uid}|${data.state === "ended" ? "final" : "live"}`;
  if (key !== sessionUid) {
    map?.destroy();
    app.innerHTML = shell();
    sessionUid = key;
    map = new TrackMap(document.getElementById("map")!);
    renderStickyObserver();
  }

  const mode = gapMode ?? defaultGapMode(kind);
  const ended = data.state === "ended";
  const classification = ended ? data.classification : null;
  const youId = data.you?.userId ?? null;
  const status = statusFor(data);

  clock.set(data.timeline?.session_time_left, data.timeline?.game_paused);
  document.getElementById("header")!.innerHTML = headerHtml(data);
  const sticky = document.getElementById("sticky")!;
  sticky.innerHTML = stickyHtml(data, status);
  document.getElementById("trackstatus")!.innerHTML = ended ? "" : trackStatusHtml(status);

  const board = document.getElementById("board")!;
  board.dataset.kind = kind;
  board.classList.toggle("final", !!classification);
  const headKey = `${kind}|${mode}|${!!classification}`;
  const head = document.getElementById("board-head")!;
  if (head.dataset.sig !== headKey) {
    head.innerHTML = boardHead(kind, !!classification, mode);
    head.dataset.sig = headKey;
  }
  document.getElementById("board-title")!.textContent = classification ? "Classification" : "Leaderboard";
  document.getElementById("board-note")!.textContent =
    classification?.source === "provisional" || classification?.source === "derived" ? "Provisional" : "";

  const items = classification
    ? classificationItems(classification.rows, kind, youId)
    : boardItems(data.board, kind, mode, data.cutoff ?? null, youId);
  reconcile(document.getElementById("rows")!, items);

  const feed = document.getElementById("feed")!;
  const feedMarkup = feedHtml(data.feed ?? [], feedFilter, feedExpanded);
  if (feed.dataset.sig !== feedMarkup) {
    feed.innerHTML = feedMarkup;
    feed.dataset.sig = feedMarkup;
  }

  void map?.update(data, status);
  syncTip();
  last = data;
}

app.innerHTML = skeleton();

app.addEventListener("click", (e) => {
  const t = e.target as Element;
  if (t.closest("[data-retry]")) {
    live.refresh();
    return;
  }
  if (t.closest("[data-gap-toggle]") && last?.kind) {
    gapMode = (gapMode ?? defaultGapMode(last.kind)) === "interval" ? "leader" : "interval";
    store(GAP_KEY, gapMode);
    render(last);
    return;
  }
  const filter = t.closest<HTMLElement>("[data-filter]");
  if (filter && last) {
    feedFilter = filter.dataset.filter as FeedFilter;
    store(FILTER_KEY, feedFilter);
    render(last);
    return;
  }
  if (t.closest("[data-toggle-feed]") && last) {
    feedExpanded = !feedExpanded;
    render(last);
  }
});

setInterval(() => {
  const value = clock.current();
  document.querySelectorAll<HTMLElement>("[data-clock]").forEach((el) => {
    el.textContent = value === null ? "—" : formatClock(value);
  });
}, 250);

initTips();

const live = startPolling<LiveResponse>({
  url: "/api/live",
  intervalMs: 3000,
  onData: render,
  onError: (failures) => {
    if (!last || failures >= 3) {
      render({ state: "none", error: "The connection dropped. This page will keep trying." });
    }
  },
});

startPolling<PositionsResponse>({
  url: "/api/positions",
  intervalMs: 1000,
  onData: (res) => {
    if (res.live && res.sessionUid && sessionUid?.startsWith(res.sessionUid)) map?.ingestPositions(res);
  },
});
