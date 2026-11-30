// Feature: skeleton, task 6.7 (Req 6.9, 6.11). The landing still redraws the real replay:
// the guided first night played along its guide, laid out by the kit's layoutWorldlines.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { layoutWorldlines } from "../../packages/hindsight/src/replay/index.ts";
import { guidedFirstNight } from "../../apps/night-desk/scenarios/guided-first-night.ts";
import script from "../../apps/night-desk/scenarios/desk/guided-first-night.ts";
import { guidePath } from "../../apps/night-desk/src/model/guided-path.ts";
import { foldNight } from "../../apps/night-desk/src/model/night.ts";
import { toLedger, toNames, toParticipants, toReplayScenario } from "../../apps/night-desk/src/model/replay-input.ts";
import { formatClock } from "../../apps/night-desk/src/model/clock-format.ts";

const html = readFileSync(new URL("../../site/index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../../site/site.css", import.meta.url), "utf8");
const svg = html.match(/<figure class="still">\s*<svg[^>]*>([\s\S]*?)<\/svg>/)[1];

/** Every element in the still as { tag, attrs, text }. Text joins tspans with a space. */
function elements(src) {
  const out = [];
  const re = /<(line|rect|text)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  for (const m of src.matchAll(re)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    const inner = m[3] ?? "";
    const parts = [...inner.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((t) => t[1]);
    out.push({ tag: m[1], attrs, text: (parts.length > 0 ? parts.join(" ") : inner).trim() });
  }
  return out;
}
const num = (e, k) => Number(e.attrs[k]);
const els = elements(svg);
const pick = (key, id, tag) => els.filter((e) => e.attrs[key] === id && (tag === undefined || e.tag === tag));

let layout;
let clock;
beforeAll(() => {
  const log = guidePath(script);
  const folded = foldNight(script, log);
  if (!folded.ok) throw new Error(folded.error.message);
  const state = folded.value;
  clock = (t) => formatClock(script.startClock + t);
  layout = layoutWorldlines({
    ledger: toLedger(script, log),
    scenario: toReplayScenario(guidedFirstNight, script, state),
    participants: toParticipants(guidedFirstNight),
    names: toNames(guidedFirstNight, state, script, clock),
  });
});

/** The still's time scale, fitted from the first lane's top (time start) and bottom (time end). */
function scale() {
  const first = pick("data-line", layout.lines[0].id, "line")[0];
  const y0 = num(first, "y1");
  const k = (num(first, "y2") - y0) / (layout.time.end - layout.time.start);
  return (t) => y0 + k * (t - layout.time.start);
}
const laneX = (id) => num(pick("data-line", id, "line")[0], "x1");

describe("Req 6.11: the still is the guided night's replay layout", () => {
  it("every element names a layout id, and nothing else is drawn", () => {
    for (const e of els) {
      const keys = ["data-line", "data-signal", "data-decision", "data-tick"].filter((k) => k in e.attrs);
      expect(keys, `${e.tag} ${JSON.stringify(e.attrs)}`).toHaveLength(1);
    }
    expect(svg).not.toMatch(/<(?:circle|path|polyline|polygon|g|image)\b/);
    expect(html).not.toMatch(/r-away/);
  });

  it("draws the lanes that carry marks, in the kit's order, with the kit's labels, weights and colours", () => {
    const wanted = layout.lines.filter((l) => l.marks > 0);
    const drawn = [...new Set(els.filter((e) => "data-line" in e.attrs).map((e) => e.attrs["data-line"]))];
    expect(drawn).toEqual(wanted.map((l) => l.id));
    let lastX = -Infinity;
    for (const l of wanted) {
      const [label] = pick("data-line", l.id, "text");
      const [line] = pick("data-line", l.id, "line");
      expect(label.text).toBe(l.label);
      expect(num(label, "x")).toBe(num(line, "x1"));
      expect(num(line, "x1")).toBe(num(line, "x2"));
      expect(num(line, "x1")).toBeGreaterThan(lastX);
      lastX = num(line, "x1");
      expect(num(line, "stroke-width")).toBe(l.style.strokeWidth);
      expect(line.attrs.class).toBe(l.style.colour === "ink" ? "r-lane-ink" : "r-lane-grey");
      expect(line.attrs["stroke-dasharray"] ?? "").toBe(l.style.dash);
      expect(css).not.toMatch(/\.r-lane-(?:ink|grey)\s*{[^}]*stroke-width/);
    }
    // Lanes all span the same time range.
    const y = scale();
    for (const l of wanted) {
      const [line] = pick("data-line", l.id, "line");
      expect(num(line, "y1")).toBe(y(layout.time.start));
      expect(num(line, "y2")).toBe(y(layout.time.end));
    }
  });

  it("puts the kit's ticks on the same time scale, as clock times", () => {
    const y = scale();
    const ticks = els.filter((e) => "data-tick" in e.attrs);
    expect(ticks.map((e) => Number(e.attrs["data-tick"]))).toEqual([...layout.time.ticks]);
    for (const e of ticks) {
      const t = Number(e.attrs["data-tick"]);
      expect(e.text).toBe(clock(t));
      expect(num(e, "y") - 4).toBe(y(t));
    }
  });

  it("puts each decision on its actor's lane at its time, with the kit's label", () => {
    const y = scale();
    const ids = [...new Set(els.filter((e) => "data-decision" in e.attrs).map((e) => e.attrs["data-decision"]))];
    expect(ids).toEqual(layout.decisions.map((d) => d.id));
    for (const d of layout.decisions) {
      const [square] = pick("data-decision", d.id, "rect");
      const [label] = pick("data-decision", d.id, "text");
      expect(num(square, "x") + num(square, "width") / 2).toBe(laneX(d.actor));
      expect(num(square, "y") + num(square, "height") / 2).toBe(y(d.simTime));
      expect([num(square, "width"), num(square, "height")]).toEqual([8, 12]);
      expect(label.text).toBe(d.label);
      expect(label.attrs["text-anchor"]).toBe(d.side === "left" ? "end" : "start");
      expect(num(label, "y") - 4).toBe(y(d.simTime));
    }
  });

  it("draws every signal from its sender, with its fate, delay and tone", () => {
    const y = scale();
    const drawn = els.filter((e) => "data-signal" in e.attrs);
    expect(drawn.map((e) => e.attrs["data-signal"])).toEqual(layout.signals.map((s) => s.id));
    for (const s of layout.signals) {
      const [line] = pick("data-signal", s.id, "line");
      expect(num(line, "x1")).toBe(laneX(s.from));
      expect(num(line, "y1")).toBe(y(s.sentAt));
      expect(line.attrs.class).toBe(s.tone === "loss" ? "r-loss" : "r-msg");
      expect(line.attrs["stroke-dasharray"]).toBe(s.dotted ? "2 3" : undefined);
      if (s.fate === "received") {
        expect(num(line, "x2")).toBe(laneX(s.to));
        expect(num(line, "y2")).toBe(y(s.arrivedAt));
      } else {
        expect(s.fate).toBe("never-arrived");
        // Stops short: between sender and receiver, below the send, never on the receiver's lane.
        const [a, b] = [laneX(s.from), laneX(s.to)].sort((p, q) => p - q);
        expect(num(line, "x2")).toBeGreaterThan(a);
        expect(num(line, "x2")).toBeLessThan(b);
        expect(num(line, "y2")).toBeGreaterThan(num(line, "y1"));
      }
    }
  });

  it("has exactly one loss line: Sam's text at 11:24 pm, while you were at 206", () => {
    const loss = layout.signals.filter((s) => s.tone === "loss");
    expect(loss).toHaveLength(1);
    expect(clock(loss[0].sentAt)).toBe("11:24 pm");
    expect(html).toMatch(/reached the duty phone at 11:24 pm, while you were at 206/);
  });

  it("the caption's times match the decisions", () => {
    const caption = html.match(/<figcaption id="still-caption">([^<]+)<\/figcaption>/)[1];
    const times = layout.decisions.map((d) => clock(d.simTime));
    expect(times).toEqual(["11:10 pm", "11:15 pm", "11:18 pm", "11:28 pm"]);
    expect(caption).toContain("Priya's text at 11:10 pm, the floor chat at 11:15, 206 at 11:18, a log entry at 11:28.");
  });
});
