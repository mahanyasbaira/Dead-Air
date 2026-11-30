/**
 * "Hear it" runner (consoles 1.2, 1.3, 3.6, 3.7; design "Signal side as built").
 *
 * One device plays a short message through its speaker and decodes it from its
 * own microphone. The sound path reuses {@link AcousticTransport} (with
 * `hearOwnSignal`, the one exception to half-duplex) and the drill's microphone
 * probe and fallback, {@link selectTransport}. When the device does not hear
 * itself (the microphone stayed quiet, or nothing readable was heard), the
 * runner reports what it observed and plays the same message over the simulated
 * line: framed, modulated and demodulated in memory, one byte-time at a time,
 * so the bytes arrive at the rate sound would deliver them.
 *
 * Every side effect is injected through {@link HearItDeps}; tests need no
 * hardware and no real time. No wall clock, no randomness.
 */
import { demodulate, modulate, samplesPerSymbol, BAUD } from "../modem/fsk";
import { frame, parse, parsePartial } from "../modem/frame";
import { AcousticTransport, createWebAudioIO, type AudioIO } from "./acoustic";
import { CAPTURE_THRESHOLD_DBFS } from "./acoustic-capture";
import { selectTransport, type FallbackCause, type MediaDevicesLike, type TimerLike } from "./select";
import type { HearItOptions, HearItReason, HearItResult, RunHearIt } from "./hear-it-types";
import type { PartialDecode, Transport, TransportEvent } from "./types";

/** How long to wait after playback for the burst's outcome, in milliseconds. */
export const HEAR_GRACE_MS = 800;

/** Sample rate of the in-memory simulated path. */
export const SIMULATED_SAMPLE_RATE = 48000;

/** One byte on air (8 symbols), in milliseconds: the simulated path's decode step. */
export const BYTE_MS = (8 * 1000) / BAUD;

/** Byte shown where the frame ended before a byte could be read. */
const MISSING = 0x3f; // "?"

const SELF_ID = "self";

export interface HearItDeps {
  /** `navigator.mediaDevices`, read when a run starts. */
  mediaDevices: () => MediaDevicesLike | undefined;
  /** `window.isSecureContext`, read when a run starts. */
  isSecureContext: () => boolean | undefined;
  /** Open the speaker and microphone. Called only after the probe succeeded. */
  createIO: () => Promise<AudioIO>;
  /** Resolve after `ms`, or as soon as `signal` aborts. */
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Timer pair for the microphone probe's timeout. */
  timers?: TimerLike;
  /** Probe timeout; defaults to the drill's 10 s. */
  timeoutMs?: number;
}

/** Probe causes, worded as Hear it reasons. */
export const CAUSE_REASON: Readonly<Record<FallbackCause, HearItReason>> = {
  denied: "denied",
  "no-device": "unavailable",
  error: "unavailable",
  insecure: "insecure",
  timeout: "timeout",
};

/** `next` strictly extends `prev`: longer, and starts with every byte of it. */
export function extendsPrefix(prev: Uint8Array, next: Uint8Array): boolean {
  if (next.length <= prev.length) return false;
  for (let i = 0; i < prev.length; i++) if (prev[i] !== next[i]) return false;
  return true;
}

/**
 * Compare what was read from a damaged frame with what was sent. Returns the
 * bytes to show (padded with "?" up to the declared length) and every position
 * that is missing or differs from the sent message.
 */
export function markDamage(
  sent: Uint8Array,
  read: Uint8Array,
  expected: number,
): { payload: Uint8Array; undecodable: number[] } {
  const length = Math.max(expected, read.length);
  const payload = new Uint8Array(length);
  const undecodable: number[] = [];
  for (let i = 0; i < length; i++) {
    const have = i < read.length;
    payload[i] = have ? read[i] : MISSING;
    if (!have || i >= sent.length || read[i] !== sent[i]) undecodable.push(i);
  }
  return { payload, undecodable };
}

function abortError(signal: AbortSignal): unknown {
  return signal.reason ?? new Error("aborted");
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw abortError(signal);
}

/** `p`, or a rejection as soon as `signal` aborts (closing audio need not end playback). */
function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(abortError(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(abortError(signal));
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}

/** `selectTransport` always builds a fallback; Hear it uses its own, so this one does nothing. */
const UNUSED_FALLBACK: Transport = {
  send() {},
  on: () => () => {},
  mode: "idle",
  close() {},
};

export function createHearIt(deps: HearItDeps): RunHearIt {
  /** The message over the simulated line, decoded one byte-time at a time. */
  async function simulated(options: HearItOptions, reason: HearItReason): Promise<HearItResult> {
    const { message, signal, onProgress } = options;
    const samples = modulate(frame(message), SIMULATED_SAMPLE_RATE);
    const byteSamples = samplesPerSymbol(SIMULATED_SAMPLE_RATE) * 8;
    const byteCount = Math.round(samples.length / byteSamples);
    let shown: Uint8Array = new Uint8Array(0);
    onProgress({ kind: "line", state: "sending" });
    onProgress({ kind: "level", measured: false, carrier: true });
    for (let k = 1; k <= byteCount; k++) {
      await deps.wait(BYTE_MS, signal);
      throwIfAborted(signal);
      const read = parsePartial(demodulate(samples.subarray(0, k * byteSamples), SIMULATED_SAMPLE_RATE));
      if (read && extendsPrefix(shown, read.bytes)) {
        if (shown.length === 0) onProgress({ kind: "line", state: "receiving" });
        shown = read.bytes;
        onProgress({ kind: "bytes", bytes: shown, expected: read.expected });
      }
    }
    onProgress({ kind: "level", measured: false, carrier: false });
    onProgress({ kind: "line", state: "quiet" });
    const parsed = parse(demodulate(samples, SIMULATED_SAMPLE_RATE));
    if (!parsed.ok) return { kind: "failed", channel: "simulated", reason };
    return { kind: "heard", channel: "simulated", payload: parsed.payload, undecodable: [], reason };
  }

  async function fallBack(options: HearItOptions, reason: HearItReason): Promise<HearItResult> {
    options.onProgress({ kind: "fallback", reason });
    return simulated(options, reason);
  }

  /** Play the message and listen for it. Returns the reason to fall back when nothing readable was heard. */
  async function overSound(
    options: HearItOptions,
    transport: AcousticTransport,
  ): Promise<HearItResult | HearItReason> {
    const { message, signal, onProgress } = options;
    let listening = false;
    let playing = false;
    let loudest = -Infinity;
    let shown: Uint8Array = new Uint8Array(0);
    let burstPartial: PartialDecode | null = null;
    let outcome: { event: TransportEvent; partial: PartialDecode | null } | null = null;
    let settle: () => void = () => {};
    const settled = new Promise<void>((r) => (settle = r));

    transport.onLevel((reading) => {
      if (!listening || !reading.measured) return;
      if (playing) loudest = Math.max(loudest, reading.dbfs);
      onProgress({ kind: "level", measured: true, dbfs: reading.dbfs });
    });
    transport.onPartial((partial) => {
      if (!listening) return;
      burstPartial = partial;
      if (!extendsPrefix(shown, partial.bytes)) return;
      if (shown.length === 0) onProgress({ kind: "line", state: "receiving" });
      shown = partial.bytes;
      onProgress({ kind: "bytes", bytes: shown, expected: partial.expected });
    });
    transport.on((event) => {
      const partial = burstPartial;
      burstPartial = null;
      // Only a burst that carried a readable header is ours; room noise is not.
      if (!listening || outcome || (event.kind !== "received" && partial === null)) return;
      outcome = { event, partial };
      settle();
    });

    listening = true;
    playing = true;
    onProgress({ kind: "line", state: "sending" });
    await abortable(transport.send({ sender: SELF_ID, recipient: SELF_ID, payload: message, sendTime: 0 }), signal);
    playing = false;
    throwIfAborted(signal);
    await Promise.race([settled, deps.wait(HEAR_GRACE_MS, signal)]);
    throwIfAborted(signal);
    onProgress({ kind: "line", state: "quiet" });

    const heard = outcome as { event: TransportEvent; partial: PartialDecode | null } | null;
    if (heard?.event.kind === "received" && heard.event.payload) {
      return { kind: "heard", channel: "sound", payload: heard.event.payload, undecodable: [] };
    }
    if (heard?.partial) {
      const { payload, undecodable } = markDamage(message, heard.partial.bytes, heard.partial.expected);
      return { kind: "heard", channel: "sound", payload, undecodable };
    }
    // Nothing readable. The microphone stayed quiet while the speaker played:
    // the device may remove its own sound, or the mic is muted or far away.
    return loudest < CAPTURE_THRESHOLD_DBFS ? "self-cancelled" : "timeout";
  }

  return async function runHearIt(options: HearItOptions): Promise<HearItResult> {
    const { signal, isMuted } = options;
    throwIfAborted(signal);
    if (isMuted() || options.muteSignal?.aborted) return fallBack(options, "muted");

    const selection = await selectTransport({
      mediaDevices: deps.mediaDevices(),
      isSecureContext: deps.isSecureContext(),
      createAcoustic: async () => {
        const io = await deps.createIO();
        const transport = new AcousticTransport({
          io,
          localId: SELF_ID,
          remoteId: SELF_ID,
          now: () => 0,
          hearOwnSignal: true,
        });
        try {
          await transport.start();
        } catch (e) {
          transport.close();
          throw e;
        }
        return transport;
      },
      createScripted: () => UNUSED_FALLBACK,
      signal,
      ...(deps.timers ? { timers: deps.timers } : {}),
      ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
    });
    if (selection.kind === "cancelled") throw abortError(signal);
    if (selection.kind === "scripted") return fallBack(options, CAUSE_REASON[selection.cause]);

    const transport = selection.transport as AcousticTransport;
    const release = (): void => transport.close();
    // Leaving the screen or turning mute on both end the sound path at once:
    // closing the transport closes the audio context, which stops the tones.
    const stop = new AbortController();
    const onStop = (): void => {
      release();
      stop.abort(signal.aborted ? abortError(signal) : new Error("muted"));
    };
    const { muteSignal } = options;
    signal.addEventListener("abort", onStop, { once: true });
    muteSignal?.addEventListener("abort", onStop, { once: true });
    let result: HearItResult | HearItReason;
    try {
      // Muting while the permission prompt was open still means: play nothing.
      if (isMuted() || muteSignal?.aborted) result = "muted";
      else result = await overSound({ ...options, signal: stop.signal }, transport);
    } catch {
      if (signal.aborted) throw abortError(signal);
      if (muteSignal?.aborted) {
        options.onProgress({ kind: "line", state: "quiet" });
        result = "muted";
      } else {
        // The speaker could not play (the audio context failed or was taken away).
        result = "unavailable";
      }
    } finally {
      signal.removeEventListener("abort", onStop);
      muteSignal?.removeEventListener("abort", onStop);
      release();
    }
    throwIfAborted(signal);
    return typeof result === "string" ? fallBack(options, result) : result;
  };
}

/** A wait on the browser's timer that ends early when `signal` aborts. */
export function timerWait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = (): void => {
      globalThis.clearTimeout(handle);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const handle = globalThis.setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

/** The browser runner: real microphone, real speaker, the bundled worklet. */
export const runHearIt: RunHearIt = createHearIt({
  mediaDevices: () => globalThis.navigator?.mediaDevices,
  isSecureContext: () => (typeof globalThis.isSecureContext === "boolean" ? globalThis.isSecureContext : undefined),
  createIO: async () => {
    const worklet = await import("./acoustic-worklet?worker&url");
    return createWebAudioIO(worklet.default);
  },
  wait: timerWait,
});
