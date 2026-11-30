/**
 * AudioWorklet shell. The only file that touches AudioWorkletGlobalScope.
 *
 * It does no DSP of its own: it hands each 128-sample input block to the pure
 * {@link BurstCapture} and posts finished bursts to the main thread, where the
 * transport runs the B1 demodulator. Messages in: `{ type: "listen", on }`.
 * Messages out:
 * - `{ type: "burst", samples, sampleRate }`: one finished burst.
 * - `{ type: "progress", samples }`: new samples of a burst still open, every
 *   `PARTIAL_EVERY_SECONDS`; in order they are a prefix of the coming burst.
 * - `{ type: "level", dbfs, capturing }`: one reading per `LEVEL_WINDOW_SECONDS`
 *   window from the pure {@link LevelMeter}. The meter runs while capture is
 *   off too, so a device can measure its own speaker while it transmits.
 *
 * Load with `audioContext.audioWorklet.addModule(url)` where `url` is the
 * bundled URL of this file, then `new AudioWorkletNode(ctx, WORKLET_NAME)`.
 */
import { BurstCapture, LevelMeter, PARTIAL_EVERY_SECONDS, WORKLET_NAME } from "./acoustic-capture";

// Minimal declarations: TypeScript's DOM lib omits the worklet global scope.
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
}
declare function registerProcessor(
  name: string,
  ctor: new () => AudioWorkletProcessor,
): void;

class CaptureProcessor extends AudioWorkletProcessor {
  private readonly capture = new BurstCapture({ sampleRate });
  private readonly meter = new LevelMeter(sampleRate);
  private readonly partialEvery = Math.round(sampleRate * PARTIAL_EVERY_SECONDS);
  private sincePartial = 0;
  private listening = true;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; on?: boolean };
      if (data.type === "listen") {
        this.listening = data.on === true;
        if (!this.listening) {
          this.capture.reset();
          this.sincePartial = 0;
        }
      }
    };
  }

  process(inputs: Float32Array[][]): boolean {
    const block = inputs[0]?.[0];
    if (!block) return true;
    for (const dbfs of this.meter.push(block)) {
      this.port.postMessage({ type: "level", dbfs, capturing: this.listening && this.capture.capturing });
    }
    if (!this.listening) return true;
    const burst = this.capture.push(block);
    if (burst) {
      this.sincePartial = 0;
      this.port.postMessage({ type: "burst", samples: burst, sampleRate }, [burst.buffer]);
    } else if (this.capture.capturing) {
      this.sincePartial += block.length;
      if (this.sincePartial >= this.partialEvery) {
        this.sincePartial = 0;
        const samples = this.capture.takeNew();
        this.port.postMessage({ type: "progress", samples }, [samples.buffer]);
      }
    }
    return true;
  }
}

registerProcessor(WORKLET_NAME, CaptureProcessor);
