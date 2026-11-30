import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { AcousticTransport, type AudioIO } from "./acoustic";
import { modulate, samplesPerSymbol } from "../modem/fsk";
import { frame } from "../modem/frame";
import type { LevelReading, PartialDecode, TransportEvent } from "./types";

/**
 * Example and property tests for the acoustic transport's level readings
 * (consoles 3.7, task 28.1) and partial decode (consoles 3.6, task 29).
 * **Validates: Requirements 3.6, 3.7.**
 */
const SR = 48000;

class FakeIO implements AudioIO {
  readonly sampleRate = SR;
  listening = true;
  private burst: (s: Float32Array) => void = () => {};
  private level: (r: { dbfs: number; capturing: boolean }) => void = () => {};
  private progress: (s: Float32Array) => void = () => {};
  private release: () => void = () => {};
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
  onLevel(l: (r: { dbfs: number; capturing: boolean }) => void): void {
    this.level = l;
  }
  onBurstProgress(l: (s: Float32Array) => void): void {
    this.progress = l;
  }
  window(dbfs: number, capturing: boolean): void {
    this.level({ dbfs, capturing });
  }
  grow(soFar: Float32Array): void {
    this.progress(soFar);
  }
  hear(s: Float32Array): void {
    this.burst(s);
  }
  close(): void {}
}

async function setup(hearOwnSignal = false) {
  const io = new FakeIO();
  const tr = new AcousticTransport({ io, localId: "tower", remoteId: "booth", now: () => 1, hearOwnSignal });
  await tr.start();
  const levels: LevelReading[] = [];
  const partials: PartialDecode[] = [];
  const events: TransportEvent[] = [];
  tr.onLevel((r) => levels.push(r));
  tr.onPartial((p) => partials.push(p));
  tr.on((e) => events.push(e));
  return { io, tr, levels, partials, events };
}

const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe("AcousticTransport level readings", () => {
  it("passes measured windows on only while receiving or transmitting", async () => {
    const { io, tr, levels } = await setup();
    io.window(-70, false); // quiet line: nothing
    io.window(-20, true); // a burst is being captured
    const sending = tr.send({ sender: "tower", recipient: "booth", payload: Uint8Array.of(65), sendTime: 0 });
    io.window(-12, false); // own speaker while transmitting
    io.finishPlayback();
    await sending;
    io.window(-70, false);
    expect(levels).toEqual([
      { measured: true, dbfs: -20 },
      { measured: true, dbfs: -12 },
    ]);
  });
});

describe("AcousticTransport partial decode", () => {
  it("reports the prefix as it is decoded, then the whole burst before its outcome", async () => {
    const { io, partials, events } = await setup();
    const samples = modulate(frame(new TextEncoder().encode("Gate B")), SR);
    const byte = samplesPerSymbol(SR) * 8;
    for (let k = 1; k * byte <= samples.length; k++) io.grow(samples.subarray(0, k * byte));
    expect(events).toEqual([]);
    io.hear(samples);
    const lengths = partials.map((p) => p.bytes.length);
    expect(lengths.slice(0, -1)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(partials.every((p) => p.sender === "booth" && p.expected === 6)).toBe(true);
    expect(text(partials[partials.length - 1].bytes)).toBe("Gate B");
    expect(events.map((e) => e.kind)).toEqual(["received"]);
  });

  it("does not decode its own speaker in the drill (half-duplex)", async () => {
    const { io, tr, partials, events } = await setup(false);
    const samples = modulate(frame(Uint8Array.of(1, 2, 3)), SR);
    const sending = tr.send({ sender: "tower", recipient: "booth", payload: Uint8Array.of(1, 2, 3), sendTime: 0 });
    expect(io.listening).toBe(false);
    io.grow(samples);
    io.hear(samples);
    expect(partials).toEqual([]);
    expect(events).toEqual([]);
    io.finishPlayback();
    await sending;
    expect(io.listening).toBe(true);
  });

  it("reports a burst dropped by a local send as one collision (consoles 3.4)", async () => {
    const { io, tr, partials, events } = await setup(false);
    const samples = modulate(frame(new TextEncoder().encode("Wind picking up")), SR);
    io.grow(samples.subarray(0, Math.floor(samples.length / 2)));
    expect(partials.length).toBeGreaterThan(0);
    const before = partials.length;
    const sending = tr.send({ sender: "tower", recipient: "booth", payload: Uint8Array.of(71), sendTime: 0 });
    expect(io.listening).toBe(false);
    expect(events).toEqual([{ kind: "collision", simTime: 1, sender: "booth", recipient: "tower" }]);
    io.grow(samples);
    io.finishPlayback();
    await sending;
    expect(partials.length).toBe(before);
    expect(events).toHaveLength(1);
  });
  it("reports no collision when nothing was arriving", async () => {
    const { io, tr, events } = await setup(false);
    const sending = tr.send({ sender: "tower", recipient: "booth", payload: Uint8Array.of(71), sendTime: 0 });
    io.finishPlayback();
    await sending;
    expect(events).toEqual([]);
  });
  it("decodes its own speaker only when hearOwnSignal is set (Hear it)", async () => {
    const { io, tr, partials, events } = await setup(true);
    const payload = Uint8Array.of(7, 8, 9);
    const samples = modulate(frame(payload), SR);
    const sending = tr.send({ sender: "tower", recipient: "booth", payload, sendTime: 0 });
    expect(io.listening).toBe(true);
    io.grow(samples);
    io.hear(samples);
    io.finishPlayback();
    await sending;
    expect(partials.length).toBeGreaterThan(0);
    expect(events.map((e) => e.kind)).toEqual(["received"]);
  });

  it("never reports a partial that is not a prefix of the payload, for any payload (clean line)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 20 }), fc.integer({ min: 1, max: 40 }), async (payload, stepBytes) => {
        const { io, partials } = await setup();
        const samples = modulate(frame(payload), SR);
        const step = samplesPerSymbol(SR) * stepBytes;
        for (let end = step; end < samples.length; end += step) io.grow(samples.subarray(0, end));
        io.hear(samples);
        let last = 0;
        partials.forEach((p, i) => {
          expect(Array.from(p.bytes)).toEqual(Array.from(payload.slice(0, p.bytes.length)));
          expect(p.expected).toBe(payload.length);
          if (i < partials.length - 1) expect(p.bytes.length).toBeGreaterThan(last);
          last = p.bytes.length;
        });
        expect(last).toBe(payload.length);
      }),
      { numRuns: 20 },
    );
  });
});
