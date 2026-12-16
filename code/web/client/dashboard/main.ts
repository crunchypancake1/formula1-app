import type { LiveResponse, PositionsResponse } from "../../shared/api";
import { BOARD_FINAL_CLASS, boardHead, button, DASHBOARD_IDS, dashboardShell, emptyState, skeleton } from "../../ui/components";
import { formatClock } from "../shared/format";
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

function emptyHtml(error: string | null): string {
  return emptyState({
    icon: "clock",
    heading: error ? "Can’t reach the live feed" : "No session right now",
    message: error ?? "Nothing is being tracked at the moment. This page updates by itself the moment a practice, qualifying or race session starts.",
    actions: error ? [button({ label: "Try again", data: { retry: "" } })] : [],
  });
}

function renderStickyObserver(): void {
  observer?.disconnect();
  const header = document.getElementById(DASHBOARD_IDS.header);
  const sticky = document.getElementById(DASHBOARD_IDS.sticky);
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
    app.innerHTML = dashboardShell();
    sessionUid = key;
    map = new TrackMap(document.getElementById(DASHBOARD_IDS.map)!);
    renderStickyObserver();
  }

  const mode = gapMode ?? defaultGapMode(kind);
  const ended = data.state === "ended";
  const classification = ended ? data.classification : null;
  const youId = data.you?.userId ?? null;
  const status = statusFor(data);

  clock.set(data.timeline?.session_time_left, data.timeline?.game_paused);
  document.getElementById(DASHBOARD_IDS.header)!.innerHTML = headerHtml(data);
  const sticky = document.getElementById(DASHBOARD_IDS.sticky)!;
  sticky.innerHTML = stickyHtml(data, status);
  document.getElementById(DASHBOARD_IDS.trackStatus)!.innerHTML = ended ? "" : trackStatusHtml(status);

  const board = document.getElementById(DASHBOARD_IDS.board)!;
  board.dataset.kind = kind;
  board.classList.toggle(BOARD_FINAL_CLASS, !!classification);
  const headKey = `${kind}|${mode}|${!!classification}`;
  const head = document.getElementById(DASHBOARD_IDS.boardHead)!;
  if (head.dataset.sig !== headKey) {
    head.innerHTML = boardHead({ kind, final: !!classification, gapLabel: gapHeading(kind, mode) });
    head.dataset.sig = headKey;
  }
  document.getElementById(DASHBOARD_IDS.boardTitle)!.textContent = classification ? "Classification" : "Leaderboard";
  document.getElementById(DASHBOARD_IDS.boardNote)!.textContent =
    classification?.source === "provisional" || classification?.source === "derived" ? "Provisional" : "";

  const items = classification
    ? classificationItems(classification.rows, kind, youId)
    : boardItems(data.board, kind, mode, data.cutoff ?? null, youId);
  reconcile(document.getElementById(DASHBOARD_IDS.boardRows)!, items);

  const feed = document.getElementById(DASHBOARD_IDS.feed)!;
  const feedMarkup = feedHtml(data.feed ?? [], feedFilter, feedExpanded);
  if (feed.dataset.sig !== feedMarkup) {
    feed.innerHTML = feedMarkup;
    feed.dataset.sig = feedMarkup;
  }

  void map?.update(data, status);
  syncTip();
  last = data;
}

app.innerHTML = skeleton({ rows: 10 });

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
