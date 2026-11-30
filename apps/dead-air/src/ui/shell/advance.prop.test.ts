import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { initialState, nextSimTime, timelineSteps } from "hindsight";
import { staticOnChannel9 } from "../../scenarios/static-on-channel-9";
import { appendAdvance, appendSend, appendWire, applyEntry, deriveState } from "./log";
import { restore, serialize } from "./persist";
import type { ConsoleLogEntry } from "./types";

const scenario = staticOnChannel9;
const steps = timelineSteps(scenario);
const last = steps[steps.length - 1];

type Op =
  | { wire: number }
  | { send: { t: number; text: string | undefined } }
  | { next: true };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.constantFrom(...steps).map((t) => ({ wire: t })),
  fc.record({ t: fc.constantFrom(...steps), text: fc.option(fc.string({ maxLength: 12 }), { nil: undefined }) }).map((send) => ({ send })),
  fc.constant({ next: true as const }),
);

function build(ops: readonly Op[]): ConsoleLogEntry[] {
  let log: ConsoleLogEntry[] = [];
  ops.forEach((op, i) => {
    if ("wire" in op) {
      log = appendWire(log, { kind: "received", simTime: op.wire, sender: "dispatch", recipient: "field", payload: Uint8Array.of(65) });
    } else if ("send" in op) {
      log = appendSend(log, {
        id: `field-${i}`,
        sender: "field",
        recipient: "dispatch",
        sendTime: op.send.t,
        bytes: 3,
        ...(op.send.text === undefined ? {} : { text: op.send.text }),
      });
    } else {
      const cursor = deriveState(scenario, log).cursorSimTime;
      if (cursor < last) log = appendAdvance(log, nextSimTime(scenario, cursor));
    }
  });
  return log;
}

describe("Next minute", () => {
  // Feature: consoles, Property 9: "Next minute" moves to exactly the next beat
  // **Validates: Requirements 4.8, 6.2**
  it("moves the cursor to the next beat, never back, and round-trips through storage", () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 15 }), (ops) => {
        const log = build(ops);
        const before = deriveState(scenario, log);
        if (before.cursorSimTime < last) {
          const next = nextSimTime(scenario, before.cursorSimTime);
          const after = deriveState(scenario, appendAdvance(log, next));
          expect(after.cursorSimTime).toBe(next);
          expect(after.cursorSimTime).toBeGreaterThan(before.cursorSimTime);
        }
        // An advance to an earlier time never moves the cursor back.
        const back = deriveState(scenario, appendAdvance(log, 0));
        expect(back.cursorSimTime).toBe(before.cursorSimTime);
        // Whole-log replay equals one-by-one application.
        const incremental = log.reduce(applyEntry, initialState(scenario));
        expect(JSON.stringify(incremental)).toBe(JSON.stringify(before));
        // Round-trip with advance entries and send text.
        const r = restore(serialize({ version: 1, scenarioId: scenario.id, seed: 9, mode: "solo", log }));
        expect(r.ok).toBe(true);
        if (r.ok) {
          expect(r.run.log.filter((e) => e.kind !== "wire")).toEqual(log.filter((e) => e.kind !== "wire"));
          expect(JSON.stringify(r.state)).toBe(JSON.stringify(before));
        }
      }),
      { numRuns: 200 },
    );
  });
});
