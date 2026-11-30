import { describe, expect, it } from "vitest";
import { createPrng } from "hindsight";
import { createHearIt, type HearItDeps } from "./hear-it";
import type { AudioIO } from "./acoustic";
import { CAPTURE_THRESHOLD_DBFS } from "./acoustic-capture";
import type { MediaDevicesLike } from "./select";
import type { HearItProgress, HearItResult } from "./hear-it-types";

const SR = 48000;
const MESSAGE = new TextEncoder().encode("Wind picking up at the stage.");

type Room = "clean" | "self-cancelled" | "noise" | "damaged";

/**
 * Speaker and microphone in one room. With `clean` the microphone hears exactly
 * what the speaker plays; with `self-cancelled` it hears near silence; with
 * `noise` it hears loud seeded noise and no frame; with `damaged` the end of the
 * payload is overwritten by noise.
 */
class RoomIO implements AudioIO {
  readonly sampleRate = SR;
  started = false;
  closed = false;
  listening = true;
  private onBurst: (s: Float32Array) => void = () => {};
  private levelListeners: ((r: { dbfs: number; capturing: boolean }) => void)[] = [];
  private progressListeners: ((s: Float32Array) => void)[] = [];
  constructor(private readonly room: Room, private readonly hold = false) {}
  pendingPlay: (() => void) | null = null;

  async start(cb: (s: Float32Array) => void): Promise<void> {
    this.started = true;
    this.onBurst = cb;
  }
  setListening(on: boolean): void {
    this.listening = on;
  }
  onLevel(l: (r: { dbfs: number; capturing: boolean }) => void): void {
    this.levelListeners.push(l);
  }
  onBurstProgress(l: (s: Float32Array) => void): void {
    this.progressListeners.push(l);
  }
  play(samples: Float32Array): Promise<void> {
    if (this.hold) return new Promise((r) => (this.pendingPlay = r));
    const rng = createPrng(5);
    let heard: Float32Array;
    if (this.room === "self-cancelled") heard = samples.map(() => 0.001 * (rng.nextFloat() - 0.5));
    else if (this.room === "noise") heard = samples.map(() => 0.8 * (rng.nextFloat() - 0.5));
    else if (this.room === "damaged") {
      heard = samples.slice();
      const from = Math.floor(heard.length * 0.8);
      for (let i = from; i < heard.length; i++) heard[i] = 0.8 * (rng.nextFloat() - 0.5);
    } else heard = samples.slice();
    const loud = this.room !== "self-cancelled";
    const window = 960;
    for (let i = 0; i + window <= heard.length; i += window) {
      let sum = 0;
      for (let k = i; k < i + window; k++) sum += heard[k] * heard[k];
      const dbfs = 20 * Math.log10(Math.sqrt(sum / window) || 1e-6);
      this.levelListeners.forEach((l) => l({ dbfs, capturing: loud }));
    }
    if (loud && this.listening) {
      const step = Math.round(SR * 0.125);
      for (let end = step; end < heard.length; end += step) {
        this.progressListeners.forEach((l) => l(heard.subarray(0, end)));
      }
      this.onBurst(heard);
    }
    return Promise.resolve();
  }
  close(): void {
    this.closed = true;
  }
}

function mic(behaviour: "grant" | "deny" | "missing" | "hang"): MediaDevicesLike & { stopped: number } {
  const devices = {
    stopped: 0,
    getUserMedia() {
      if (behaviour === "deny") return Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" }));
      if (behaviour === "missing") return Promise.reject(Object.assign(new Error("no"), { name: "NotFoundError" }));
      if (behaviour === "hang") return new Promise<never>(() => {});
      return Promise.resolve({ getTracks: () => [{ stop: () => void devices.stopped++ }] });
    },
  };
  return devices;
}

function harness(io: RoomIO, devices: MediaDevicesLike | undefined, extra: Partial<HearItDeps> = {}) {
  const run = createHearIt({
    mediaDevices: () => devices,
    isSecureContext: () => true,
    createIO: async () => io,
    wait: () => Promise.resolve(),
    ...extra,
  });
  const progress: HearItProgress[] = [];
  const controller = new AbortController();
  const go = (isMuted = false): Promise<HearItResult> =>
    run({ message: MESSAGE, signal: controller.signal, onProgress: (p) => progress.push(p), isMuted: () => isMuted });
  return { go, progress, controller };
}

const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe("runHearIt", () => {
  it("decodes its own speaker from its own microphone and shows the bytes arriving", async () => {
    const io = new RoomIO("clean");
    const { go, progress } = harness(io, mic("grant"));
    const result = await go();
    expect(result).toMatchObject({ kind: "heard", channel: "sound", undecodable: [] });
    if (result.kind === "heard") expect(text(result.payload)).toBe("Wind picking up at the stage.");
    expect(result.kind === "heard" && result.reason).toBeFalsy();
    const lines = progress.flatMap((p) => (p.kind === "line" ? [p.state] : []));
    expect(lines).toEqual(["sending", "receiving", "quiet"]);
    const bytes = progress.flatMap((p) => (p.kind === "bytes" ? [p.bytes.length] : []));
    expect(bytes.length).toBeGreaterThan(2);
    expect(bytes[bytes.length - 1]).toBe(MESSAGE.length);
    expect(progress.some((p) => p.kind === "level" && p.measured)).toBe(true);
    expect(progress.some((p) => p.kind === "fallback")).toBe(false);
    expect(io.closed).toBe(true);
  });

  it("says so and runs the message over the simulated line when the microphone stays quiet while the speaker plays", async () => {
    const io = new RoomIO("self-cancelled");
    const { go, progress } = harness(io, mic("grant"));
    const result = await go();
    expect(progress).toContainEqual({ kind: "fallback", reason: "self-cancelled" });
    expect(result).toMatchObject({ kind: "heard", channel: "simulated", reason: "self-cancelled", undecodable: [] });
    if (result.kind === "heard") expect(text(result.payload)).toBe("Wind picking up at the stage.");
    // The microphone is released before the simulated run.
    expect(io.closed).toBe(true);
    const after = progress.slice(progress.findIndex((p) => p.kind === "fallback"));
    for (const p of after) if (p.kind === "level") expect(p.measured).toBe(false);
    expect(after.some((p) => p.kind === "bytes")).toBe(true);
  });

  it("uses the capture threshold to tell a quiet microphone from a loud unreadable room", async () => {
    expect(CAPTURE_THRESHOLD_DBFS).toBeCloseTo(-33.98, 1);
    const { go, progress } = harness(new RoomIO("noise"), mic("grant"));
    const result = await go();
    expect(progress).toContainEqual({ kind: "fallback", reason: "timeout" });
    expect(result).toMatchObject({ kind: "heard", channel: "simulated", reason: "timeout" });
  });

  it("marks damaged bytes instead of hiding or correcting them", async () => {
    const { go } = harness(new RoomIO("damaged"), mic("grant"));
    const result = await go();
    expect(result.kind).toBe("heard");
    if (result.kind !== "heard") return;
    expect(result.channel).toBe("sound");
    expect(result.undecodable.length).toBeGreaterThan(0);
    for (let i = 0; i < result.payload.length; i++) {
      if (!result.undecodable.includes(i)) expect(result.payload[i]).toBe(MESSAGE[i]);
    }
  });

  it.each([
    ["deny", "denied"],
    ["missing", "unavailable"],
  ] as const)("falls back when the microphone is %s", async (behaviour, reason) => {
    const io = new RoomIO("clean");
    const { go, progress } = harness(io, mic(behaviour));
    const result = await go();
    expect(progress).toContainEqual({ kind: "fallback", reason });
    expect(result).toMatchObject({ kind: "heard", channel: "simulated", reason });
    expect(io.started).toBe(false);
  });

  it("falls back with 'unavailable' when there is no mediaDevices at all", async () => {
    const { go } = harness(new RoomIO("clean"), undefined);
    expect(await go()).toMatchObject({ channel: "simulated", reason: "unavailable" });
  });

  it("falls back with 'insecure' on a page without HTTPS", async () => {
    const io = new RoomIO("clean");
    const run = createHearIt({
      mediaDevices: () => mic("grant"),
      isSecureContext: () => false,
      createIO: async () => io,
      wait: () => Promise.resolve(),
    });
    const result = await run({ message: MESSAGE, signal: new AbortController().signal, onProgress: () => {}, isMuted: () => false });
    expect(result).toMatchObject({ channel: "simulated", reason: "insecure" });
  });

  it("falls back with 'timeout' when the permission prompt is never answered", async () => {
    const { go } = harness(new RoomIO("clean"), mic("hang"), {
      timers: { setTimeout: (fn) => (queueMicrotask(fn), 1), clearTimeout: () => {} },
    });
    expect(await go()).toMatchObject({ channel: "simulated", reason: "timeout" });
  });

  it("plays nothing and asks for no microphone while muted", async () => {
    const devices = mic("grant");
    let asked = 0;
    const counting: MediaDevicesLike = { getUserMedia: (c) => (asked++, devices.getUserMedia(c)) };
    const io = new RoomIO("clean");
    const { go, progress } = harness(io, counting);
    const result = await go(true);
    expect(asked).toBe(0);
    expect(io.started).toBe(false);
    expect(progress[0]).toEqual({ kind: "fallback", reason: "muted" });
    expect(result).toMatchObject({ channel: "simulated", reason: "muted" });
  });

  it("releases the microphone and rejects when the screen closes mid-playback", async () => {
    const io = new RoomIO("clean", true);
    const { go, controller } = harness(io, mic("grant"));
    const pending = go();
    for (let i = 0; i < 20 && !io.pendingPlay; i++) await Promise.resolve();
    expect(io.pendingPlay).not.toBeNull();
    controller.abort();
    await expect(pending).rejects.toBeDefined();
    expect(io.closed).toBe(true);
  });

  it("stops the tones and finishes over the simulated line when mute turns on mid-playback", async () => {
    const io = new RoomIO("clean", true);
    const run = createHearIt({
      mediaDevices: () => mic("grant"),
      isSecureContext: () => true,
      createIO: async () => io,
      wait: () => Promise.resolve(),
    });
    const progress: HearItProgress[] = [];
    const mute = new AbortController();
    const controller = new AbortController();
    const pending = run({
      message: MESSAGE,
      signal: controller.signal,
      onProgress: (p) => progress.push(p),
      isMuted: () => mute.signal.aborted,
      muteSignal: mute.signal,
    });
    for (let i = 0; i < 20 && !io.pendingPlay; i++) await Promise.resolve();
    expect(io.pendingPlay).not.toBeNull();
    expect(io.closed).toBe(false);
    mute.abort();
    // Closing the audio is what stops the tones; it happens at once, not after playback.
    expect(io.closed).toBe(true);
    const result = await pending;
    expect(result).toMatchObject({ kind: "heard", channel: "simulated", reason: "muted", undecodable: [] });
    if (result.kind === "heard") expect(text(result.payload)).toBe("Wind picking up at the stage.");
    const at = progress.findIndex((p) => p.kind === "fallback");
    expect(progress[at]).toEqual({ kind: "fallback", reason: "muted" });
    expect(progress[at - 1]).toEqual({ kind: "line", state: "quiet" });
    expect(controller.signal.aborted).toBe(false);
  });
  it("plays nothing when mute turned on while the microphone was being opened", async () => {
    const io = new RoomIO("clean");
    const mute = new AbortController();
    const run = createHearIt({
      mediaDevices: () => mic("grant"),
      isSecureContext: () => true,
      createIO: async () => {
        mute.abort();
        return io;
      },
      wait: () => Promise.resolve(),
    });
    const progress: HearItProgress[] = [];
    // Mute is pressed while the microphone is being opened (the permission prompt).
    const result = await run({
      message: MESSAGE,
      signal: new AbortController().signal,
      onProgress: (p) => progress.push(p),
      isMuted: () => false,
      muteSignal: mute.signal,
    });
    expect(io.started).toBe(true);
    expect(progress[0]).toEqual({ kind: "fallback", reason: "muted" });
    expect(progress.some((p) => p.kind === "level" && p.measured)).toBe(false);
    expect(result).toMatchObject({ channel: "simulated", reason: "muted" });
    expect(io.closed).toBe(true);
  });
  it("rejects at once when already aborted", async () => {
    const { go, controller } = harness(new RoomIO("clean"), mic("grant"));
    controller.abort();
    await expect(go()).rejects.toBeDefined();
  });
});
