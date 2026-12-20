import type { LiveResponse, PositionsResponse, TrackInfo } from "../../shared/api";
import type { BoardRow } from "../../shared/board";
import { contrastColor, teamColor } from "../../ui/teams";
import type { TrackStatus } from "../shared/trackStatus";

const TRACK_SLUGS: Record<string, string> = {
  MELBOURNE: "melbourne", SHANGHAI: "shanghai", SAKHIR_BAHRAIN: "sakhir-bahrain",
  CATALUNYA: "catalunya", MONACO: "monaco", MONTREAL: "montreal",
  SILVERSTONE: "silverstone", SILVERSTONE_REVERSE: "silverstone",
  HUNGARORING: "hungaroring", SPA: "spa", MONZA: "monza", SINGAPORE: "singapore",
  SUZUKA: "suzuka", ABU_DHABI: "abu-dhabi", TEXAS: "texas", BRAZIL: "brazil",
  AUSTRIA: "austria", AUSTRIA_REVERSE: "austria", MEXICO: "mexico",
  BAKU_AZERBAIJAN: "baku-azerbaijan", ZANDVOORT: "zandvoort", ZANDVOORT_REVERSE: "zandvoort",
  IMOLA: "imola", JEDDAH: "jeddah", MIAMI: "miami", LAS_VEGAS: "las-vegas", LOSAIL: "losail",
};

interface Zone {
  el: SVGPathElement;
  start: number;
  end: number;
  points: Float32Array;
  n: number;
}

interface CarState {
  dist: number;
  speedMps: number;
  sampleAt: number;
  renderedDist: number;
  frozen: boolean;
  pit: boolean;
  /** The board has the car in the garage (stale in qualifying/practice). */
  idle: boolean;
  position: number | null;
}

interface CarMeta {
  race_number: number;
  team_name: string;
  driver_name: string;
  gap: string;
}

const EASE_MS = 250;
const STALE_MS = 2500;
const FLASHBACK_JUMP_M = 200;
const ZONE_SAMPLE_STEP = 2;
const MAP_PADDING = 24;
const FALLBACK_AFTER_MS = 3500;

// Exactly one zone per track straddles the start/finish line, so its end
// fraction sits below its start; both helpers unroll it onto a 0..2 line.
function zoneSpan(zone: Zone): number {
  return zone.end > zone.start ? zone.end - zone.start : zone.end + 1 - zone.start;
}

function zoneOffset(zone: Zone, f: number): number {
  return f >= zone.start ? f - zone.start : f + 1 - zone.start;
}

function pointAtFraction(zones: Zone[], f: number): { x: number; y: number } | null {
  if (!zones.length) return null;
  const zone = zones.find((z) => zoneOffset(z, f) < zoneSpan(z)) ?? zones[zones.length - 1];
  const t = Math.min(1, Math.max(0, zoneOffset(zone, f) / (zoneSpan(zone) || 1)));
  const idx = t * (zone.n - 1);
  const i0 = Math.floor(idx);
  const i1 = Math.min(zone.n - 1, i0 + 1);
  const frac = idx - i0;
  const pts = zone.points;
  return {
    x: pts[i0 * 2] + (pts[i1 * 2] - pts[i0 * 2]) * frac,
    y: pts[i0 * 2 + 1] + (pts[i1 * 2 + 1] - pts[i0 * 2 + 1]) * frac,
  };
}

function shortestDelta(from: number, to: number, trackLen: number | null): number {
  const raw = to - from;
  if (!trackLen) return raw;
  return ((raw % trackLen) + trackLen * 1.5) % trackLen - trackLen / 2;
}

function buildZone(el: SVGPathElement): Zone {
  const len = el.getTotalLength();
  const n = Math.max(2, Math.ceil(len / ZONE_SAMPLE_STEP) + 1);
  const points = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const p = el.getPointAtLength((i / (n - 1)) * len);
    points[i * 2] = p.x;
    points[i * 2 + 1] = p.y;
  }
  return { el, start: parseFloat(el.dataset.start ?? "0"), end: parseFloat(el.dataset.end ?? "0"), points, n };
}

/**
 * The live track map: the circuit's SVG cropped to its drawn extent, cars
 * interpolated between 1 s position samples, marshal-zone flags and the
 * race-wide status painted onto the circuit itself.
 */
export class TrackMap {
  private slug: string | null = null;
  private zones: Zone[] = [];
  private scale: { x: number; y: number } | null = null;
  private svgCache = new Map<string, Promise<string | null>>();
  private cars = new Map<number, CarState>();
  private meta = new Map<number, CarMeta>();
  private dots = new Map<number, HTMLButtonElement>();
  private trackLength: number | null = null;
  private youId: number | null = null;
  private leaderId: number | null = null;
  private frozenAll = false;
  private raf: number | null = null;
  private last: number | null = null;
  private readonly abort = new AbortController();
  private readonly resizeObserver: ResizeObserver;

  constructor(private container: HTMLElement) {
    const { signal } = this.abort;
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) {
          if (this.raf) cancelAnimationFrame(this.raf);
          this.raf = null;
        } else if (!this.raf) {
          this.last = null;
          this.raf = requestAnimationFrame((t) => this.tick(t));
        }
      },
      { signal }
    );
    this.resizeObserver = new ResizeObserver(() => this.recomputeScale());
    this.resizeObserver.observe(container);
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  /** Stops the animation loop and removes the listeners and the size observer; the instance is unusable afterwards. */
  destroy(): void {
    this.abort.abort();
    this.resizeObserver.disconnect();
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.reset();
  }

  reset(): void {
    this.cars.clear();
    this.meta.clear();
    this.dots.forEach((d) => d.remove());
    this.dots.clear();
  }

  private loadSvg(slug: string): Promise<string | null> {
    const cached = this.svgCache.get(slug);
    if (cached) return cached;
    // Only a successful fetch stays cached; one dropped request must not disable this circuit's map.
    const p = fetch(`/images/track-layouts/${slug}.svg`)
      .then((r) => (r.ok ? r.text() : null))
      .catch(() => null)
      .then((text) => {
        if (!text) this.svgCache.delete(slug);
        return text;
      });
    this.svgCache.set(slug, p);
    return p;
  }

  private showNoMap(): void {
    if (!this.container.querySelector(".no-map")) {
      this.container.innerHTML = '<div class="no-map">Track map unavailable for this circuit.</div>';
      this.container.style.aspectRatio = "";
    }
    this.slug = null;
    this.zones = [];
    this.scale = null;
  }

  private recomputeScale(): void {
    const svg = this.container.querySelector<SVGSVGElement>("svg.track-map-svg");
    if (!svg) {
      this.scale = null;
      return;
    }
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    this.scale = rect.width && vb.width ? { x: rect.width / vb.width, y: rect.height / vb.height } : null;
  }

  /** Injects the circuit once per slug, cropped to the bounding box of the drawn path. */
  private async ensureMap(track: TrackInfo | null | undefined): Promise<void> {
    const slug = track ? TRACK_SLUGS[track.name] : undefined;
    if (!slug) return this.showNoMap();
    if (this.slug === slug && this.container.querySelector("svg.track-map-svg")) return;

    const text = await this.loadSvg(slug);
    if (!text) return this.showNoMap();

    const parsed = new DOMParser().parseFromString(text, "image/svg+xml").querySelector<SVGSVGElement>("svg");
    if (!parsed) return this.showNoMap();
    parsed.querySelectorAll("style").forEach((style) => style.remove());
    const svg = document.importNode(parsed, true);
    svg.classList.add("track-map-svg");
    this.container.replaceChildren(svg);
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>("path.zone"));

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of paths) {
      const b = p.getBBox();
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
    if (Number.isFinite(minX)) {
      const w = maxX - minX + MAP_PADDING * 2;
      const h = maxY - minY + MAP_PADDING * 2;
      svg.setAttribute("viewBox", `${minX - MAP_PADDING} ${minY - MAP_PADDING} ${w} ${h}`);
      this.container.style.aspectRatio = `${w} / ${h}`;
    }
    this.zones = paths.map(buildZone).sort((a, b) => a.start - b.start);
    this.slug = slug;
    this.recomputeScale();
  }

  private paintStatus(flags: readonly string[], status: TrackStatus): void {
    this.container.classList.toggle("map-sc", status.kind === "sc" || status.kind === "vsc");
    this.container.classList.toggle("map-red", status.kind === "red");
    for (const z of this.zones) {
      const idx = Number(z.el.dataset.zone);
      z.el.classList.toggle("yellow", flags[idx] === "YELLOW");
    }
  }

  /** Called with each full `/api/live` response. */
  async update(data: LiveResponse, status: TrackStatus): Promise<void> {
    const board = data.board ?? [];
    this.trackLength = data.track?.track_length ?? null;
    this.youId = data.you?.userId ?? null;
    this.frozenAll = data.state === "ended";

    this.meta.clear();
    for (const r of board) {
      this.meta.set(r.user_id, {
        race_number: r.race_number,
        team_name: r.team_name,
        driver_name: r.driver_name,
        gap: r.position === null ? "" : `P${r.position}`,
      });
    }
    this.leaderId = board.find((r) => r.position === 1)?.user_id ?? null;

    const onTrack = board.filter((r) => r.state === "running" || r.state === "pit" || r.state === "finished");
    this.syncMembership(onTrack, performance.now());
    await this.ensureMap(data.track);
    this.paintStatus(data.timeline?.marshal_zone_flags ?? [], status);
  }

  /**
   * The full poll owns which cars are on the map; the position poll owns how
   * they move. A car the board has but the map doesn't is seeded here, and the
   * full poll only moves a car when no position sample has arrived lately.
   */
  private syncMembership(rows: readonly BoardRow[], now: number): void {
    const keep = new Set<number>();
    for (const r of rows) {
      keep.add(r.user_id);
      const idle = r.state === "pit" && r.pit_status !== "PITTING" && r.pit_status !== "IN_PIT_AREA";
      const pit = r.state === "pit";
      const prior = this.cars.get(r.user_id);
      if (!prior) {
        if (r.lap_distance == null) continue;
        this.cars.set(r.user_id, {
          dist: r.lap_distance,
          speedMps: r.speed != null && r.speed > 0 ? r.speed / 3.6 : 0,
          sampleAt: now,
          renderedDist: r.lap_distance,
          frozen: pit || this.frozenAll,
          pit,
          idle,
          position: r.position,
        });
        continue;
      }
      prior.idle = idle;
      prior.pit = pit;
      prior.position = r.position ?? prior.position;
      prior.frozen = prior.pit || prior.idle || this.frozenAll;
      if (now - prior.sampleAt > FALLBACK_AFTER_MS && r.lap_distance != null) this.move(prior, r.lap_distance, r.speed, now);
    }
    for (const id of Array.from(this.cars.keys())) if (!keep.has(id)) this.cars.delete(id);
  }

  /** Called with each `/api/positions` sample; moves cars the full poll already placed. */
  ingestPositions(res: PositionsResponse): void {
    if (!res.live || !res.positions) return;
    const now = performance.now();
    for (const s of res.positions) {
      const car = this.cars.get(s.user_id);
      if (!car) continue;
      car.pit = s.pit_status === "PITTING" || s.pit_status === "IN_PIT_AREA" || car.idle;
      car.frozen = car.pit || this.frozenAll;
      if (s.position != null) car.position = s.position;
      if (s.lap_distance == null) {
        car.frozen = true;
        continue;
      }
      this.move(car, s.lap_distance, s.speed, now);
    }
  }

  private move(car: CarState, dist: number, speed: number | null, now: number): void {
    const flashback = shortestDelta(car.dist, dist, this.trackLength) < -FLASHBACK_JUMP_M;
    car.dist = dist;
    car.speedMps = speed != null && speed > 0 ? speed / 3.6 : 0;
    car.sampleAt = now;
    if (flashback) car.renderedDist = dist;
  }

  private tick(now: number): void {
    const dt = this.last != null ? now - this.last : 16;
    this.last = now;
    this.cars.forEach((st) => {
      const stale = now - st.sampleAt > STALE_MS;
      const target = st.frozen || stale || !st.speedMps ? st.dist : st.dist + st.speedMps * ((now - st.sampleAt) / 1000);
      const delta = shortestDelta(st.renderedDist, target, this.trackLength);
      const rendered = st.renderedDist + delta * (1 - Math.exp(-dt / EASE_MS));
      st.renderedDist = this.trackLength ? ((rendered % this.trackLength) + this.trackLength) % this.trackLength : rendered;
    });
    this.renderDots();
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private renderDots(): void {
    if (!this.zones.length || !this.scale) return;
    const stale = new Set(this.dots.keys());

    this.cars.forEach((st, uid) => {
      const meta = this.meta.get(uid);
      if (!meta) return;
      stale.delete(uid);
      const f = this.trackLength ? (((st.renderedDist / this.trackLength) % 1) + 1) % 1 : null;
      const pt = f === null ? null : pointAtFraction(this.zones, f);

      let el = this.dots.get(uid);
      if (!el) {
        el = document.createElement("button");
        el.type = "button";
        el.className = "car-dot";
        this.container.appendChild(el);
        this.dots.set(uid, el);
      }
      el.style.background = teamColor(meta.team_name);
      el.style.color = contrastColor(teamColor(meta.team_name));
      el.style.opacity = st.pit ? "0.5" : "1";
      el.style.zIndex = uid === this.youId ? "4" : uid === this.leaderId ? "3" : "2";
      el.classList.toggle("you", uid === this.youId);
      el.dataset.tip = `${meta.driver_name}${st.position != null ? ` · P${st.position}` : ""}`;
      el.textContent = String(meta.race_number);
      if (pt) {
        el.style.display = "grid";
        el.style.transform = `translate3d(${pt.x * this.scale!.x}px,${pt.y * this.scale!.y}px,0)`;
      } else {
        el.style.display = "none";
      }
    });

    stale.forEach((id) => {
      this.dots.get(id)?.remove();
      this.dots.delete(id);
    });
  }
}
