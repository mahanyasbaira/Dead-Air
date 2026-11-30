// Habit figures as plain sentences and unit-bearing cells. Pure. No ranking words,
// no judgement: each sentence states a count and what it counts.
// Internal to the replay folder; not exported from the kit's entries.
import type { Habits } from "../ledger/habits";
import type { HistoryKnowledge } from "./types";

const roundTo = (n: number, step: number): number => Math.round(n / step) * step;

/** "1 character", "31 characters". Bytes of typed text are shown as characters. */
export function characters(n: number): string {
  const v = Math.round(n);
  return `${v} ${v === 1 ? "character" : "characters"}`;
}

/** "4 minutes", "1.5 minutes", "4 time units" when the record names no unit. */
export function duration(n: number, unit: string | null): string {
  const v = roundTo(n, 0.1);
  const text = Number.isInteger(v) ? String(v) : v.toFixed(1);
  const word = unit ?? "time unit";
  return `${text} ${v === 1 ? word : `${word}s`}`;
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Two or three sentences for one participant. */
export function habitSentences(
  label: string,
  h: Habits | undefined,
  history: HistoryKnowledge,
  unit: string | null,
): string[] {
  if (history === "arrivals-only" || h === undefined || h.transmissions === null) {
    return [`What ${label} sent is not in this record.`];
  }
  const out: string[] = [];
  if (h.transmissions === 0) {
    out.push(`${label} sent nothing.`);
  } else {
    const parts: string[] = [];
    if (h.meanBytes !== null) parts.push(`about ${characters(h.meanBytes)} long`);
    if (h.meanAirtime !== null) parts.push(`on the line for ${duration(h.meanAirtime, unit)}`);
    out.push(
      `${label} sent ${count(h.transmissions, "message", "messages")}` +
        (parts.length > 0
          ? `, ${parts.join(" and ")}${h.transmissions === 1 ? "" : " on average"}`
          : "") +
        ".",
    );
    const involved = h.collisionsInvolved ?? 0;
    if (involved === 0) {
      out.push(h.transmissions === 1 ? "It did not collide." : "None of them collided.");
    } else {
      out.push(
        `${count(involved, "message", "messages")} ended in a collision` +
          (h.collisionsCaused === null ? "." : `; ${label} began second in ${h.collisionsCaused}.`),
      );
    }
  }
  if (h.readBack !== null) {
    out.push(`${h.readBack.read} of ${h.readBack.received} that arrived were read back before the next decision.`);
  }
  return out;
}
