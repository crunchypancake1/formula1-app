import { describe, expect, it } from "vitest";
import { sessionHeader, sessionHeaderFrame } from "./sessionHeader";

const base = { ended: false, title: "Race", track: "Monza — Italy", readout: null, weather: null, yourRace: false };

describe("sessionHeader", () => {
  it("frames an element the view can fill", () => {
    expect(sessionHeaderFrame({ id: "header" })).toBe('<header id="header" class="session-header"></header>');
  });

  it("shows the live badge, and the finished one once ended", () => {
    expect(sessionHeader(base)).toContain("badge--live");
    expect(sessionHeader({ ...base, ended: true })).toContain("badge--finished");
  });

  it("offers the personal view only to a matched viewer", () => {
    expect(sessionHeader(base)).not.toContain("Your race");
    expect(sessionHeader({ ...base, yourRace: true })).toContain('href="/me"');
    expect(sessionHeader(base)).toContain('href="/news"');
    expect(sessionHeader({ ...base, yourRace: true })).toMatch(/<span class="session-header__links">.*\/me.*\/news.*<\/span>/);
  });

  it("shows the readout and weather when there are any", () => {
    const html = sessionHeader({ ...base, readout: { value: "12 / 50", label: "LAP" }, weather: "Clear" });
    expect(html).toContain("12 / 50");
    expect(html).toContain("session-header__weather");
  });

  it("escapes the title, track, readout and weather", () => {
    const html = sessionHeader({ ...base, title: "<script>", track: "<script>", readout: { value: "<script>", label: "<script>" }, weather: "<script>" });
    expect(html).not.toContain("<script>");
  });
});
