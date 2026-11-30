import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { layoutOptionsArb, worldlineInputArb } from "./arbitraries";
import { axisFrame, TICK_X0, TICK_X1 } from "./frame";
import { labelBox, segmentHitsBox } from "./labels";
import { layoutWorldlines } from "./worldlines";

// Feature: seance-replay, Property 15: No decision label is crossed by a line
// **Validates: Requirements 2.5**

const word = fc.stringMatching(/^[A-Za-z']{1,14}$/);
const title = fc.array(word, { minLength: 1, maxLength: 10 }).map((ws) => ws.join(" "));

describe("Property 15: no decision label is crossed by a line", () => {
  it("keeps every label box clear of signals, arrival ticks, worldlines and axis ticks", () => {
    fc.assert(
      fc.property(worldlineInputArb, fc.array(title, { minLength: 4, maxLength: 4 }), layoutOptionsArb, (input, titles, options) => {
        const scenario = {
          ...input.scenario,
          events: input.scenario.events.map((e, i) => ({ ...e, title: titles[i % titles.length] as string })),
        };
        const layout = layoutWorldlines({ ...input, scenario }, options);
        const frame = axisFrame(layout, (t) => `minute ${t}`);
        const segments: [number, number, number, number][] = [
          ...layout.signals.map((s): [number, number, number, number] => [s.x1, s.y1, s.x2, s.y2]),
          ...layout.arrivals.map((a): [number, number, number, number] => [a.x, a.y, a.x + a.dx, a.y]),
          ...layout.lines.map((l): [number, number, number, number] => [l.x, l.yTop, l.x, l.yBottom]),
          ...frame.ticks.map((k): [number, number, number, number] => [TICK_X0, k.y, TICK_X1, k.y]),
        ];
        for (const d of layout.decisions) {
          const box = labelBox(d.label, d.labelX, d.labelY, d.side);
          for (const [ax, ay, bx, by] of segments) {
            expect(segmentHitsBox(ax, ay, bx, by, box), `${d.label} at ${d.labelX},${d.labelY}`).toBe(false);
          }
          // And the label is inside the view box.
          expect(box.x0).toBeGreaterThanOrEqual(frame.minX);
          expect(box.x1).toBeLessThanOrEqual(frame.minX + frame.width);
          expect(box.y1).toBeLessThanOrEqual(frame.height);
        }
      }),
      { numRuns: 200 },
    );
  });
});
