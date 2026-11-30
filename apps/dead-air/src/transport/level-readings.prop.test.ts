import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ChannelProfile } from "hindsight";
import { createScriptedTransport } from "./scripted";
import { createLoopbackTransport, type BroadcastChannelLike } from "./loopback";
import type { LevelReading, Transport } from "./types";

/**
 * Feature: consoles, Property 12 (transport half): a simulated line reports only
 * whether its carrier is on, never a level, and the readings follow the sends.
 * **Validates: Requirements 3.7, 3.8.**
 */
const CLEAN: ChannelProfile = { minDelay: 1, maxDelay: 1, dropProb: 0, bitFlipProb: 0 };

const silentChannel = (): BroadcastChannelLike => ({ postMessage() {}, onmessage: null, close() {} });

type Step = "send" | "end";

function drive(make: () => { t: Transport; end: () => void }, steps: Step[]): LevelReading[] {
  const { t, end } = make();
  const readings: LevelReading[] = [];
  t.onLevel?.((r) => readings.push(r));
  let at = 0;
  for (const s of steps) {
    if (s === "send") t.send({ sender: "me", recipient: "you", payload: Uint8Array.of(1, 2), sendTime: at++ });
    else end();
  }
  return readings;
}

/** What the readings must be: carrier on at the first send after quiet, off at the first end after it. */
function expected(steps: Step[]): LevelReading[] {
  const out: LevelReading[] = [];
  let on = false;
  for (const s of steps) {
    if (s === "send" && !on) out.push({ measured: false, carrier: (on = true) });
    if (s === "end" && on) out.push({ measured: false, carrier: (on = false) });
  }
  return out;
}

const makers = {
  scripted: () => {
    const t = createScriptedTransport({ seed: 3, profile: CLEAN, schedule: [], localId: "me" });
    return { t, end: () => void t.resolve() };
  },
  loopback: () => {
    const t = createLoopbackTransport({ seed: 3, profile: CLEAN, localId: "me", channel: silentChannel() });
    return { t, end: () => t.endTransmit() };
  },
};

describe.each(Object.entries(makers))("%s transport level readings", (_name, make) => {
  it("reports carrier on and off with the sends, and never a measured level", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<Step>("send", "end"), { maxLength: 30 }), (steps) => {
        const readings = drive(make, steps);
        expect(readings).toEqual(expected(steps));
        for (const r of readings) expect(r.measured).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it("stops reporting after close", () => {
    const { t } = make();
    const readings: LevelReading[] = [];
    t.onLevel?.((r) => readings.push(r));
    t.close();
    t.send({ sender: "me", recipient: "you", payload: Uint8Array.of(1), sendTime: 0 });
    expect(readings).toEqual([]);
  });
});
