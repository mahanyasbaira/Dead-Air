/**
 * Pure burst capture: turns a stream of audio blocks into whole bursts.
 *
 * The B1 demodulator works on a buffer holding one frame, so something has to
 * decide where a burst starts and ends. This is a small energy gate: a block
 * whose RMS reaches `threshold` opens a burst; `hangoverBlocks` consecutive
 * quiet blocks close it. One block of pre-roll is kept so the first symbol is
 * not clipped. Chunk size is free (the AudioWorklet delivers 128 samples).
 *
 * No Web Audio here. The worklet shell feeds blocks in; the transport decodes
 * what comes out.
 */
import { rmsOf, toDbfs } from "./acoustic-metadata";

/** Registered name of the capture processor. */
export const WORKLET_NAME = "dead-air-capture";

/** Default RMS that opens a burst (about -34 dBFS). */
export const CAPTURE_THRESHOLD = 0.02;

/** {@link CAPTURE_THRESHOLD} in dBFS, for comparing with level readings. */
export const CAPTURE_THRESHOLD_DBFS = toDbfs(CAPTURE_THRESHOLD);

/** Length of one level-strip analysis window, in seconds (consoles 3.7). */
export const LEVEL_WINDOW_SECONDS = 0.02;

/** How often the worklet hands on the samples of a burst still open, in seconds (consoles 3.6). */
export const PARTIAL_EVERY_SECONDS = 0.125;

/** A new array holding `a` then `b`. */
export function appendSamples(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/**
 * Level meter: one dBFS reading per whole window of `windowSeconds`, however the
 * input is split into blocks. A window may span block boundaries; a trailing
 * part window waits for more input.
 */
export class LevelMeter {
  readonly windowSamples: number;
  private sum = 0;
  private count = 0;

  constructor(sampleRate: number, windowSeconds: number = LEVEL_WINDOW_SECONDS) {
    this.windowSamples = Math.max(1, Math.round(sampleRate * windowSeconds));
  }

  /** Feed one block; returns the readings of every window it completed, in order. */
  push(block: Float32Array): number[] {
    const out: number[] = [];
    for (let i = 0; i < block.length; i++) {
      this.sum += block[i] * block[i];
      this.count++;
      if (this.count === this.windowSamples) {
        out.push(toDbfs(Math.sqrt(this.sum / this.count)));
        this.sum = 0;
        this.count = 0;
      }
    }
    return out;
  }
}

export interface BurstCaptureOptions {
  sampleRate: number;
  /** RMS that counts as carrier. Default 0.02 (about -34 dBFS). */
  threshold?: number;
  /** Quiet duration that ends a burst, in seconds. Default 0.05. */
  hangoverSeconds?: number;
  /** Hard cap on one burst, in seconds. Default 5. */
  maxSeconds?: number;
}

export class BurstCapture {
  private readonly threshold: number;
  private readonly hangoverSamples: number;
  private readonly maxSamples: number;
  private pre: Float32Array = new Float32Array(0);
  private chunks: Float32Array[] = [];
  private total = 0;
  private quiet = 0;
  private open = false;
  /** Samples of the open burst already handed on by {@link takeNew}. */
  private taken = 0;

  constructor(options: BurstCaptureOptions) {
    this.threshold = options.threshold ?? CAPTURE_THRESHOLD;
    this.hangoverSamples = Math.ceil((options.hangoverSeconds ?? 0.05) * options.sampleRate);
    this.maxSamples = Math.ceil((options.maxSeconds ?? 5) * options.sampleRate);
  }

  /** Whether a burst is currently being collected. */
  get capturing(): boolean {
    return this.open;
  }

  /** Feed one block. Returns a finished burst, or `null` if none ended here. */
  push(block: Float32Array): Float32Array | null {
    const loud = rmsOf(block) >= this.threshold;
    if (!this.open) {
      if (!loud) {
        this.pre = block.slice();
        return null;
      }
      this.open = true;
      this.chunks = [this.pre, block.slice()];
      this.total = this.pre.length + block.length;
      this.quiet = 0;
      this.pre = new Float32Array(0);
      return this.total >= this.maxSamples ? this.finish() : null;
    }
    this.chunks.push(block.slice());
    this.total += block.length;
    this.quiet = loud ? 0 : this.quiet + block.length;
    if (this.quiet >= this.hangoverSamples || this.total >= this.maxSamples) return this.finish();
    return null;
  }

  /** Samples collected in the open burst so far (0 when none is open). */
  get collected(): number {
    return this.open ? this.total : 0;
  }

  /**
   * The samples added to the open burst since the last call, pre-roll included.
   * Taken in order across one burst, they are always a prefix of the burst that
   * {@link push} finally returns. Empty when no burst is open.
   */
  takeNew(): Float32Array {
    if (!this.open || this.taken >= this.total) return new Float32Array(0);
    const out = new Float32Array(this.total - this.taken);
    let at = 0;
    let pos = 0;
    for (const c of this.chunks) {
      const end = pos + c.length;
      if (end > this.taken) {
        const from = Math.max(0, this.taken - pos);
        out.set(c.subarray(from), at);
        at += c.length - from;
      }
      pos = end;
    }
    this.taken = this.total;
    return out;
  }

  /** Drop any partial burst (used while the device is transmitting). */
  reset(): void {
    this.pre = new Float32Array(0);
    this.chunks = [];
    this.total = 0;
    this.quiet = 0;
    this.open = false;
    this.taken = 0;
  }

  private finish(): Float32Array {
    const out = new Float32Array(this.total);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
    }
    this.reset();
    return out;
  }
}
