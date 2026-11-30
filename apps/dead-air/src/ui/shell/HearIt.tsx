/**
 * Hear it (consoles 1.2, 1.3): one device plays a short message and listens
 * for it. This screen only shows what the injected runner reports: the line
 * state, the bytes as they are decoded, and one result sentence. It holds no
 * modem code. If the runner fell back to the simulated line, one sentence says
 * why.
 *
 * The run starts when the screen mounts (the click on "Hear it" is the user
 * gesture) and is aborted when the screen goes away, so the runner can release
 * the microphone. Escape goes back.
 *
 * While the line is busy a level strip draws what the runner measured (or only
 * the carrier, on the simulated line). Under reduced motion the characters
 * appear at once with the result; the count still updates (consoles 3.6, 3.7).
 * The line state is printed above the strip, so the strip is not named again.
 *
 * Turning mute on during a run aborts the runner's `muteSignal`: the tones stop
 * and the run finishes over the simulated line (consoles 1.2). After a failed
 * run every character shown is marked unreadable (`hearItShown`).
 */
import { useEffect, useRef, useState } from "react";
import type { HearItProgress, HearItReason, HearItResult, RunHearIt } from "../../transport/hear-it-types";
import { buildPayload } from "../consoles/booth/composer";
import { toPrintLine } from "../consoles/booth/garbled";
import { hearItShown } from "./hear-shown";
import { LevelStrip, pushReading } from "../fx/waterfall";
import { usePrefersReducedMotion } from "../fx/motion/reduced";
import type { LevelReading } from "../../transport/types";
import { HEAR_IT_SENTENCE } from "./Entry";

export const HEAR_IT_MESSAGE = "Wind picking up at the stage.";

const LINE_TEXT: Readonly<Record<"quiet" | "sending" | "receiving", string>> = {
  quiet: "Line: quiet",
  sending: "Line: sending",
  receiving: "Line: receiving",
};

/** Why the message did not go (only) through sound. */
export const REASON_SENTENCE: Readonly<Record<HearItReason, string>> = {
  "self-cancelled":
    "The microphone did not pick up the speaker (some devices remove their own sound from the microphone), so the message went over the simulated line instead.",
  denied: "The microphone was not allowed, so the message went over the simulated line instead.",
  unavailable: "No microphone could be used, so the message went over the simulated line instead.",
  insecure: "The microphone needs a secure page, so the message went over the simulated line instead.",
  timeout: "Nothing could be heard in time, so the message went over the simulated line instead.",
  muted: "Sound is muted, so the message went over the simulated line instead.",
};

export function resultSentence(result: HearItResult): string {
  if (result.kind === "failed") return "The message did not come through.";
  const line = toPrintLine(result.payload, result.undecodable);
  const lost = line.glyphs.filter((g) => g.garbled || g.invalid).length;
  const where = result.channel === "sound" ? "from the speaker to the microphone" : "over the simulated line";
  return lost === 0
    ? `The message crossed ${where}, every character intact.`
    : `The message crossed ${where}. ${lost} of ${line.glyphs.length} characters could not be read.`;
}

export interface HearItProps {
  run: RunHearIt;
  isMuted: () => boolean;
  /** The visible mute control. Turning it on mid-run stops the sound. */
  muted?: boolean;
  onSolo: () => void;
  onBack: () => void;
}

export function HearIt({ run, isMuted, muted = false, onSolo, onBack }: HearItProps) {
  const [line, setLine] = useState<"quiet" | "sending" | "receiving">("quiet");
  const [bytes, setBytes] = useState<Uint8Array>(new Uint8Array(0));
  const [expected, setExpected] = useState(0);
  const [fallback, setFallback] = useState<HearItReason | null>(null);
  const [result, setResult] = useState<HearItResult | null>(null);
  const [levels, setLevels] = useState<LevelReading[]>([]);
  const reduced = usePrefersReducedMotion();
  const mutedRef = useRef(isMuted);
  mutedRef.current = isMuted;
  const muteRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (muted) muteRef.current?.abort();
  }, [muted]);

  useEffect(() => {
    const abort = new AbortController();
    const mute = new AbortController();
    muteRef.current = mute;
    const onProgress = (p: HearItProgress) => {
      if (abort.signal.aborted) return;
      if (p.kind === "line") {
        setLine(p.state);
        if (p.state === "quiet") setLevels([]);
      } else if (p.kind === "level") {
        const { kind: _kind, ...reading } = p;
        setLevels((w) => pushReading(w, reading as LevelReading));
      }
      else if (p.kind === "bytes") {
        setBytes(p.bytes);
        setExpected(p.expected);
      } else if (p.kind === "fallback") setFallback(p.reason);
    };
    run({
      message: buildPayload(HEAR_IT_MESSAGE),
      signal: abort.signal,
      onProgress,
      isMuted: () => mutedRef.current(),
      muteSignal: mute.signal,
    }).then(
      (r) => {
        if (abort.signal.aborted) return;
        setLine("quiet");
        setLevels([]);
        if (r.kind === "failed" || r.reason) setFallback(r.reason ?? null);
        setResult(r);
      },
      () => {
        if (!abort.signal.aborted) setResult({ kind: "failed", channel: "simulated", reason: "unavailable" });
      },
    );
    return () => {
      if (muteRef.current === mute) muteRef.current = null;
      abort.abort();
    };
  }, [run]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  const shown = hearItShown(result, bytes, reduced);
  const waiting = result ? "Nothing was decoded." : bytes.length > 0 ? "Decoding." : "Nothing decoded yet.";
  return (
    <section className="hear" aria-label="Hear it">
      <p className="run-sentence">{HEAR_IT_SENTENCE}</p>
      <p className="hear-line">{LINE_TEXT[line]}</p>
      <LevelStrip readings={levels} label={LINE_TEXT[line]} visible={line !== "quiet"} reducedMotion={reduced} named={false} />
      <p className="hear-bytes" aria-label={`Decoded so far: ${shown.glyphs.map((g) => g.ch).join("")}`}>
        {shown.glyphs.length === 0 ? (
          <span className="hear-wait">{waiting}</span>
        ) : (
          shown.glyphs.map((g, i) => (
            <span key={i} className={g.garbled || g.invalid ? "run-loss" : undefined}>
              {g.ch}
            </span>
          ))
        )}
      </p>
      {expected > 0 && !result && (
        <p className="run-time">
          {bytes.length} of {expected} characters
        </p>
      )}
      {fallback && <p className="run-sentence">{REASON_SENTENCE[fallback]}</p>}
      <p role="status" className="hear-result">{result ? resultSentence(result) : ""}</p>
      <p className="run-actions">
        <button type="button" className={result ? "run-btn run-primary" : "run-btn"} onClick={onSolo}>
          Try Solo
        </button>
        <button type="button" className="run-btn run-quiet" onClick={onBack}>
          Back
        </button>
      </p>
    </section>
  );
}
