/**
 * "Hear it" contract (consoles 1.2, 1.3, 3.6, 3.7; design "Interfaces the
 * signal-engineer provides"). Types only. The runner, `runHearIt` in
 * `hear-it.ts`, is written by the signal-engineer; the screen in
 * `ui/shell/HearIt.tsx` consumes it and holds no modem code.
 *
 * One device plays a short message through its speaker and decodes it from its
 * own microphone. If that cannot work, the runner plays the same message over
 * the simulated line and says why with a `reason`.
 */

import type { LevelReading } from "./types";

/** Why the demonstration did not (only) go through sound. The interface words it. */
export type HearItReason =
  /**
   * The microphone stayed quiet while the speaker played. Some devices remove
   * their own sound from the microphone; a muted or distant microphone reads
   * the same, so the interface words only what was observed.
   */
  | "self-cancelled"
  /** The person did not allow the microphone. */
  | "denied"
  /** No microphone, or the browser cannot capture audio. */
  | "unavailable"
  /** The page is not on HTTPS, so the browser gives no microphone. */
  | "insecure"
  /** Nothing decodable was heard in time. */
  | "timeout"
  /** Sound is muted (before the run, or mid-run), so nothing more plays through the speaker. */
  | "muted";

export type HearItChannel = "sound" | "simulated";

export type HearItProgress =
  /** The line changed state. */
  | { kind: "line"; state: "quiet" | "sending" | "receiving" }
  /** One reading per analysis window while sending or receiving. `measured: false` is carrier on/off only. */
  | ({ kind: "level" } & LevelReading)
  /** The decoded prefix so far. Each event's bytes extend the previous one's. */
  | { kind: "bytes"; bytes: Uint8Array; expected: number }
  /** The runner switched to the simulated line; the reason follows in the result too. */
  | { kind: "fallback"; reason: HearItReason };

export type HearItResult =
  | {
      kind: "heard";
      channel: HearItChannel;
      payload: Uint8Array;
      /** Byte positions that could not be read; empty when the frame was intact. */
      undecodable: readonly number[];
      /** Set when the message went over the simulated line instead of sound. */
      reason?: HearItReason;
    }
  | { kind: "failed"; channel: HearItChannel; reason: HearItReason };

export interface HearItOptions {
  /** At most 64 bytes. */
  message: Uint8Array;
  /** Aborted when the person leaves the screen; the runner releases the microphone. */
  signal: AbortSignal;
  onProgress: (progress: HearItProgress) => void;
  /**
   * Read before playing. When it returns true the runner plays nothing and uses
   * the simulated line with reason "muted" (the mute control is always visible).
   */
  isMuted: () => boolean;
  /**
   * Aborted when mute turns on during the run. The runner then stops the sound
   * at once and finishes over the simulated line with reason "muted".
   */
  muteSignal?: AbortSignal;
}

export type RunHearIt = (options: HearItOptions) => Promise<HearItResult>;
