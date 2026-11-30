// Replay narration: plain facts about what had reached the player at each choice.
// Pure. A missed or late item is named by its source and time, never by its text.
import { inTransitAt, knownAt } from "hindsight";
import type { Ledger, Scenario } from "hindsight";
import { formatClock } from "./clock-format";
import type { DeskScript, ItemDef, NightLog, NightState } from "./types";

const PLAYER = "ra";
const FOREVER = Number.MAX_SAFE_INTEGER;

function list(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function narrate(
  scenario: Scenario,
  script: DeskScript,
  log: NightLog,
  state: NightState,
  ledger: Ledger,
): { summary: string; decisions: string[] } {
  const clock = (minute: number): string => formatClock(script.startClock + minute);
  const sourceName = (id: string): string => scenario.roles.find((r) => r.id === id)?.name ?? id;
  const itemById = new Map<string, ItemDef>(script.items.map((i) => [i.id, i]));
  /** "a call from Phone, sent at 11:18 pm": source and time only. */
  const described = (id: string): string => {
    const item = itemById.get(id);
    return item === undefined ? id : `a ${item.kind} from ${sourceName(item.source)}, sent at ${clock(item.at)}`;
  };
  const title = (id: string): string =>
    scenario.events.find((e) => e.id === id && e.type === "message_created")?.title ?? described(id);
  const everReceived = knownAt(ledger, PLAYER, FOREVER);
  const order = new Map(state.delivered.map((d, n) => [d.id, n]));
  const byDelivery = (ids: Iterable<string>): string[] =>
    [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0) || (a < b ? -1 : a > b ? 1 : 0));
  const bySend = (ids: Iterable<string>): string[] =>
    [...ids].sort((a, b) => (itemById.get(a)?.at ?? 0) - (itemById.get(b)?.at ?? 0) || (a < b ? -1 : a > b ? 1 : 0));

  const decisions = log.entries.map((entry) => {
    const label = script.actions.find((a) => a.id === entry.actionId)?.label ?? entry.actionId;
    const known = byDelivery([...knownAt(ledger, PLAYER, entry.at)].filter((id) => itemById.has(id)));
    // Only the night's items: the staff call and her answer are drawn in the replay, not narrated.
    const transit = bySend([...inTransitAt(ledger, PLAYER, entry.at)].filter((id) => itemById.has(id)));
    const onItsWay = transit.filter((id) => everReceived.has(id));
    const missed = transit.filter((id) => !everReceived.has(id));
    const parts = [`At ${clock(entry.at)} you chose "${label}"`];
    parts.push(known.length === 0 ? "nothing had reached you yet" : `you had ${list(known.map(title))}`);
    if (onItsWay.length > 0) parts.push(`still on its way was ${list(onItsWay.map(described))}`);
    if (missed.length > 0) parts.push(`missed was ${list(missed.map(described))}`);
    return `${parts.join("; ")}.`;
  });

  const choices = log.entries.length;
  const reached = state.delivered.length;
  const arrived = reached + state.missed.length;
  const sentences = [
    `You made ${choices} ${choices === 1 ? "choice" : "choices"} between ${clock(0)} and ${clock(state.now)}.`,
    state.missed.length === 0
      ? `${cap(count(reached))} ${reached === 1 ? "thing" : "things"} reached you, and nothing was missed.`
      : `${cap(count(reached))} of ${count(arrived)} reached you.`,
  ];
  if (state.missed.length > 0) {
    const named = bySend(state.missed.map((m) => m.id)).map((id) => {
      const item = itemById.get(id) as ItemDef;
      return `a ${item.kind} on ${the(sourceName(item.source))} at ${clock(item.at)}`;
    });
    sentences.push(`You missed ${list(named)}.`);
  }
  // The same event the staff-call habit reads (habits().professional.calledAt).
  const staff = scenario.roles.find((r) => r.id === "staff")?.name ?? "the staff member on call";
  sentences.push(
    state.staffCalledAt === null ? `You did not phone ${staff}.` : `You phoned ${staff} at ${clock(state.staffCalledAt)}.`,
  );
  return { summary: sentences.join(" "), decisions };
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const count = (n: number): string => WORDS[n] ?? String(n);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "Duty phone" -> "the duty phone"; "The door" -> "the door". */
function the(name: string): string {
  if (/^the /i.test(name)) return `the ${name.slice(4)}`;
  return `the ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}

export interface LossMoment {
  itemId: string;
  /** The minute the item arrived. */
  sentAt: number;
  /**
   * Where the replay's cursor opens: the end of the action that covered the item (the
   * minute you were back), so the loss line is already drawn. The arrival minute when
   * no action covered it.
   */
  at: number;
  /** "At 11:24 pm you were at 206. This message reached the duty phone and was never read." */
  sentence: string;
}

/**
 * The first item the player missed, with one sentence on where they were and what
 * happened to it. Null when nothing was missed. Facts only, no judgement.
 */
export function lossMoment(scenario: Scenario, script: DeskScript, state: NightState): LossMoment | null {
  const first = state.missed[0];
  if (first === undefined) return null;
  const item = script.items.find((i) => i.id === first.id) as ItemDef;
  const clock = formatClock(script.startClock + first.sentAt);
  const cover = state.entries
    .map((e) => ({ e, a: script.actions.find((a) => a.id === e.actionId) }))
    .find(({ e, a }) => a !== undefined && e.at < first.sentAt && first.sentAt < e.at + a.cost);
  const covering = cover?.a;
  const where =
    covering === undefined
      ? "you were at the desk"
      : covering.attention === "away"
        ? `you were ${covering.place ?? "away from the desk"}`
        : `you were busy: ${covering.label.charAt(0).toLowerCase()}${covering.label.slice(1)}`;
  const source = the(scenario.roles.find((r) => r.id === item.source)?.name ?? item.source);
  const what =
    first.reason === "expired"
      ? "This message waited too long and expired before you saw it."
      : item.kind === "call"
        ? `This call rang on ${source} and was never answered.`
        : item.kind === "knock"
          ? `Someone knocked at ${source} and nobody answered.`
          : `This message reached ${source} and was never read.`;
  // The item's text is never part of it: nobody read it, so the replay does not either.
  const at = cover?.a === undefined ? first.sentAt : cover.e.at + cover.a.cost;
  return { itemId: item.id, sentAt: first.sentAt, at, sentence: `At ${clock} ${where}. ${what}` };
}
