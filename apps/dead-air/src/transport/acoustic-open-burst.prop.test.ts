/**
 * Feature: consoles, Property 15: An open burst never outlives a local send.
 * Validates: Requirements 3.4, 3.6
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { AcousticTransport, type AudioIO } from "./acoustic";
import { modulate } from "../modem/fsk";
import { frame } from "../modem/frame";
import type { PartialDecode, TransportEvent } from "./types";

const SR = 48000;

class FakeIO implements AudioIO {
  readonly sampleRate = SR;
  listening = true;
  private release: () => void = () => {};
  private progress: (s: Float32Array) => void = () => {};
  private burst: (s: Float32Array) => void = () => {};
  async start(cb: (s: Float32Array) => void): Promise<void> {
    this.burst = cb;
  }
  setListening(on: boolean): void {
    this.listening = on;
  }
  play(): Promise<void> {
    return new Promise((r) => (this.release = r));
  }
  finishPlayback(): void {
    this.release();
  }
  onBurstProgress(l: (s: Float32Array) => void): void {
    this.progress = l;
  }
  grow(s: Float32Array): void {
    this.progress(s);
  }
  hear(s: Float32Array): void {
    this.burst(s);
  }
  close(): void {}
}

async function setup(hearOwnSignal: boolean) {
  const io = new FakeIO();
  const tr = new AcousticTransport({ io, localId: "tower", remoteId: "booth", now: () => 3, hearOwnSignal });
  await tr.start();
  const partials: PartialDecode[] = [];
  const events: TransportEvent[] = [];
  tr.onPartial((p) => partials.push(p));
  tr.on((e) => events.push(e));
  return { io, tr, partials, events };
}

describe("AcousticTransport open burst and local send (Property 15)", () => {
  it("a drill send over any open cut emits exactly one collision and nothing more for that burst", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uint8Array({ minLength: 1, maxLength: 24 }),
        fc.double({ min: 0.01, max: 0.99, noNaN: true }),
        fc.boolean(),
        async (payload, cutAt, opened) => {
          const { io, tr, partials, events } = await setup(false);
          const samples = modulate(frame(payload), SR);
          if (opened) io.grow(samples.subarray(0, Math.max(1, Math.floor(samples.length * cutAt))));
          const shown = partials.length;
          const sending = tr.send({ sender: "tower", recipient: "booth", payload: Uint8Array.of(1), sendTime: 0 });
          expect(events).toEqual(opened ? [{ kind: "collision", simTime: 3, sender: "booth", recipient: "tower" }] : []);
          // The rest of the burst arrives while this device transmits: nothing is decoded.
          io.grow(samples);
          io.hear(samples);
          io.finishPlayback();
          await sending;
          expect(partials.length).toBe(shown);
          expect(events.length).toBe(opened ? 1 : 0);
        },
      ),
      { numRuns: 60, seed: 31515 },
    );
  });

  it("a Hear it send (hearOwnSignal) never reports a collision", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 24 }), fc.double({ min: 0.01, max: 0.99, noNaN: true }), async (payload, cutAt) => {
        const { io, tr, events } = await setup(true);
        const samples = modulate(frame(payload), SR);
        io.grow(samples.subarray(0, Math.max(1, Math.floor(samples.length * cutAt))));
        const sending = tr.send({ sender: "tower", recipient: "booth", payload, sendTime: 0 });
        io.finishPlayback();
        await sending;
        expect(events.some((e) => e.kind === "collision")).toBe(false);
      }),
      { numRuns: 40, seed: 31514 },
    );
  });
});
