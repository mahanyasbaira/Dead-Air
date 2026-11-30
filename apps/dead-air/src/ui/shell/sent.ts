/**
 * The Sent list (consoles 4.6, design Property 8). Pure: it reads the log and
 * says what became of each message this role put on the line.
 *
 * A send's state comes from the wire outcome that carries the same id. With no
 * outcome, the latest send is on air while the carrier is on. After that it is
 * lost where this device learns every outcome (Solo: the scripted line resolves
 * the whole batch when the carrier goes off), and simply sent where it cannot
 * (Two tabs, Two devices: the other end hears it, this end does not).
 */
import type { ConsoleLogEntry, RoleId, TransportEvent } from "./types";

export type SentState = "on-air" | "arrived" | "damaged" | "collided" | "lost" | "sent";

export interface SentItem {
  id: string;
  text: string;
  sendTime: number;
  state: SentState;
}

export interface SentOptions {
  /** The carrier is on right now (transport mode `transmitting`). */
  onAir: boolean;
  /** This device learns the outcome of its own sends (Solo). */
  knowsOutcome: boolean;
}

export const SENT_LABEL: Readonly<Record<SentState, string>> = {
  "on-air": "On air",
  arrived: "Arrived",
  damaged: "Arrived damaged",
  collided: "Lost in a collision",
  lost: "Lost",
  sent: "Sent",
};

/** Only these states lose something; they are the ones drawn in the loss colour. */
export function isLostState(state: SentState): boolean {
  return state === "collided" || state === "lost";
}

const FROM_OUTCOME: Readonly<Record<TransportEvent["kind"], SentState>> = {
  received: "arrived",
  garbled: "damaged",
  collision: "collided",
};

export function sentItems(log: readonly ConsoleLogEntry[], role: RoleId, options: SentOptions): SentItem[] {
  const outcomes = new Map<string, TransportEvent["kind"]>();
  for (const e of log) {
    if (e.kind !== "wire" || e.event.id === undefined) continue;
    // The first outcome for an id is what happened to it; a collision reaches
    // both sides with the same id, so either copy says the same.
    if (!outcomes.has(e.event.id)) outcomes.set(e.event.id, e.event.kind);
  }
  const seen = new Set<string>();
  const own: { id: string; text: string; sendTime: number }[] = [];
  for (const e of log) {
    if (e.kind !== "send" || e.send.sender !== role || seen.has(e.send.id)) continue;
    seen.add(e.send.id);
    own.push({
      id: e.send.id,
      text: e.send.text ?? `A message of ${e.send.bytes} ${e.send.bytes === 1 ? "byte" : "bytes"}`,
      sendTime: e.send.sendTime,
    });
  }
  return own.map((s, i) => {
    const kind = outcomes.get(s.id);
    let state: SentState;
    if (kind) state = FROM_OUTCOME[kind];
    else if (options.onAir && i === own.length - 1) state = "on-air";
    else state = options.knowsOutcome ? "lost" : "sent";
    return { ...s, state };
  });
}
