// @vitest-environment jsdom
// Readability rules for the view (Req 2.6 to 2.11, 5.5).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildParticipantsFixture } from "../engine/fixtures/participants";
import type { Scenario } from "../engine/types";
import { buildLedger } from "../ledger/ledger";
import type { LedgerEvent } from "../ledger/ledger";
import { ReplayView } from "./ReplayView";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const scenario: Scenario = {
  ...buildParticipantsFixture(["a", "b"]),
  events: [
    { id: "d1", type: "decision", simTime: 5, audience: "a", title: "Hold the gate", body: "", actor: "a" },
    { id: "d2", type: "decision", simTime: 9, audience: "b", title: "Clear the stage", body: "", actor: "b" },
  ],
};
const events: LedgerEvent[] = [
  { kind: "learned", participant: "a", factId: "f1", simTime: 1 },
  { kind: "sent", messageId: "m1", sender: "b", recipient: "a", simTime: 2, bytes: 31, airtime: 4 },
  { kind: "outcome", messageId: "m1", outcome: "received", simTime: 8 },
  { kind: "sent", messageId: "m2", sender: "a", recipient: "b", simTime: 3, bytes: 12, airtime: 2 },
  { kind: "outcome", messageId: "m2", outcome: "collision", simTime: 4 },
];
const show = (extra: Record<string, unknown> = {}) =>
  render(<ReplayView ledger={buildLedger(events)} scenario={scenario} formatTime={(t) => `Minute ${t}`} {...extra} />);

const css = (c: HTMLElement) => c.querySelector("style")?.textContent ?? "";

describe("ReplayView readability", () => {
  it("names the unit once as the axis title and labels ticks with numbers inside the view box", () => {
    const { container } = show();
    const svg = container.querySelector(".hs-frame > svg") as SVGSVGElement;
    const texts = Array.from(svg.querySelectorAll("text.hs-time")).map((t) => t.textContent);
    expect(texts.filter((t) => t === "Minute")).toHaveLength(1);
    expect(texts).toContain("2");
    expect(texts.some((t) => /Minute \d/.test(t ?? ""))).toBe(false);
    const [minX] = (svg.getAttribute("viewBox") ?? "").split(" ").map(Number);
    expect(minX).toBeLessThan(0);
  });
  it("shows one legend in the shared order, with the role line styles", () => {
    const { container } = show();
    const items = Array.from(container.querySelectorAll(".hs-legend li")).map((li) => li.textContent ?? "");
    expect(items[0]).toMatch(/^A square is a decision/);
    expect(items[1]).toMatch(/^A circle is a fact/);
    expect(items[2]).toMatch(/^A line runs from sender to receiver/);
    expect(items[3]).toMatch(/^A dotted line in the loss colour did not arrive/);
    expect(items).toContain("Participant 1: solid line.");
    expect(items).toContain("Participant 2: dashed, heavier line.");
  });
  it("puts the hint directly above the slider and the moment sentences in a polite live region", () => {
    const { container } = show();
    const slider = screen.getByRole("slider", { name: "Moment in the record" });
    const hint = screen.getByText(/^Select a decision, or move the slider/);
    expect(slider.previousElementSibling).toBe(hint);
    expect(slider.getAttribute("aria-describedby")).toBe(hint.id);
    const live = container.querySelector(".hs-side") as HTMLElement;
    expect(live.getAttribute("aria-live")).toBe("polite");
    fireEvent.keyDown(screen.getByRole("button", { name: /Hold the gate/ }), { key: "Enter" });
    expect(within(live).getByText(/^At Minute 5, Participant 1 knew about f1\.$/)).toBeTruthy();
  });
  it("draws each decision with a hit area that carries the focus outline", () => {
    const { container } = show();
    const node = screen.getByRole("button", { name: /Hold the gate/ });
    expect(node.querySelector("rect.hs-hit")).not.toBeNull();
    expect(css(container)).toMatch(/\.hs-decision:focus-visible \.hs-hit\s*\{[^}]*stroke:\s*var\(--ink[^}]*stroke-width:\s*2px/);
    expect(css(container)).toMatch(/\.hs-decision:focus\s*\{\s*outline:\s*none/);
  });
  it("styles the slider with a 2 px ink track and a 12 px square thumb", () => {
    const style = css(show().container);
    expect(style).toMatch(/::-webkit-slider-runnable-track\s*\{[^}]*height:\s*2px;[^}]*var\(--ink/);
    expect(style).toMatch(/::-webkit-slider-thumb\s*\{[^}]*width:\s*12px;[^}]*height:\s*12px;[^}]*border-radius:\s*2px/);
    expect(style).toMatch(/::-moz-range-thumb\s*\{[^}]*width:\s*12px;[^}]*height:\s*12px/);
  });
  it("draws the diagram at full scale in a scrolling frame under 720 px, never below 0.85 above it", () => {
    const { container } = show();
    const style = css(container);
    expect(style).toMatch(/\.hs-frame\s*\{[^}]*overflow-x:\s*auto/);
    expect(style).toMatch(/\.hs-frame > svg\s*\{[^}]*max-width:\s*var\(--hs-w\);[^}]*min-width:\s*calc\(var\(--hs-w\) \* 0\.85\)/);
    expect(style).toMatch(/@media \(max-width: 719px\) \{ \.hs-frame > svg \{ width: var\(--hs-w\); min-width: var\(--hs-w\); \} \}/);
    const svg = container.querySelector(".hs-frame > svg") as SVGSVGElement;
    expect(svg.style.getPropertyValue("--hs-w")).toMatch(/^\d+(\.\d+)?px$/);
  });
  it("opens the text timeline on mount when the viewport is under 720 px", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(max-width: 719px)", media: q }));
    const { container } = show();
    expect((container.querySelector("details.hs-timeline") as HTMLDetailsElement).open).toBe(true);
  });
  it("keeps the text timeline closed on a wide screen", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q }));
    const { container } = show();
    expect((container.querySelector("details.hs-timeline") as HTMLDetailsElement).open).toBe(false);
  });
  it("gives habits as sentences with units, with the full table behind a disclosure", () => {
    const { container } = show({ sections: { habits: true } });
    const text = container.querySelector(".hs-habits-text")?.textContent ?? "";
    expect(text).toContain("Participant 2 sent 1 message, about 31 characters long and on the line for 4 minutes.");
    expect(text).toContain("Participant 1 sent 1 message, about 12 characters long and on the line for 2 minutes.");
    const table = container.querySelector("table.hs-habits") as HTMLTableElement;
    expect(table.closest("details")?.querySelector("summary")?.textContent).toBe("All figures");
    expect(table.textContent).toContain("4 minutes");
    expect(table.textContent).not.toMatch(/bytes/i);
  });
});
