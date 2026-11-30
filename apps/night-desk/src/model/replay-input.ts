// Adapters from a night's log to the kit's replay inputs. Neither mutates its input.
import { buildLedger, ledgerFromChannel, replayChannelLog } from "hindsight";
import type { Ledger, LedgerEvent, Scenario, SimEvent } from "hindsight";
import type { ReplayParticipant } from "hindsight/replay";
import { intervalsFromLog, runItems } from "./attention";
import type { DeskScript, NightLog, NightState } from "./types";

/**
 * Each staff call as two messages: `call-n` from the player to the staff lane,
 * received at once, and `answer-n` back, received when the call ends. Built as
 * ledger events directly, not through the attention channel, so a call can never
 * collide with an item. n counts calls from 1.
 */
export function callEvents(script: DeskScript, log: NightLog): LedgerEvent[] {
  const out: LedgerEvent[] = [];
  let n = 0;
  for (const entry of log.entries) {
    const action = script.actions.find((a) => a.id === entry.actionId);
    if (action?.kind !== "callStaff") continue;
    n += 1;
    const end = entry.at + action.cost;
    out.push(
      { kind: "sent", messageId: `call-${n}`, sender: "ra", recipient: "staff", simTime: entry.at },
      { kind: "outcome", messageId: `call-${n}`, outcome: "received", simTime: entry.at },
      { kind: "sent", messageId: `answer-${n}`, sender: "staff", recipient: "ra", simTime: entry.at },
      { kind: "outcome", messageId: `answer-${n}`, outcome: "received", simTime: end },
    );
  }
  return out;
}

/** Rebuild the channel run for every item that arrives before the night ends, plus the staff calls. */
export function toLedger(script: DeskScript, log: NightLog): Ledger {
  const items = script.items.filter((i) => i.at < script.endsAt);
  const { events } = runItems(script, items, intervalsFromLog(script, log));
  const sends = items.map((i) => ({ id: i.id, sender: i.source, recipient: "ra", sendTime: i.at }));
  return buildLedger([...ledgerFromChannel(sends, replayChannelLog(events)), ...callEvents(script, log)]);
}

const SOURCES = ["phone", "chat", "door", "staff"] as const;

/**
 * One player (`ra`, first, labelled "You (<name>)") and the night's sources as lines. Night Desk knows every
 * source's send time, so all are complete and the view shows no limit notice.
 * Labels are the scenario's role names, never an item's text.
 */
export function toParticipants(scenario: Scenario): ReplayParticipant[] {
  const label = (id: string): string => scenario.roles.find((r) => r.id === id)?.name ?? id;
  return [
    { id: "ra", label: label("ra") === "You" ? "You" : `You (${label("ra")})`, kind: "role", history: "complete" },
    ...SOURCES.filter((id) => scenario.roles.some((r) => r.id === id)).map(
      (id): ReplayParticipant => ({ id, label: label(id), kind: "source", history: "complete" }),
    ),
  ];
}

const KIND_NAME = { call: "Call", knock: "Knock", message: "Message", note: "Note" } as const;

/**
 * Readable names for items that reached the player: the scenario's short title for
 * the item, never its body. A missed item is named by its kind, source and time
 * only ("Message on the duty phone, 11:24 pm"), never by its title or text: nobody
 * read it. Without `script`, missed items and calls get no name.
 */
export function toNames(
  scenario: Scenario,
  state: NightState,
  script?: DeskScript,
  clock: (minute: number) => string = String,
): Record<string, string> {
  const names: Record<string, string> = {};
  for (const m of state.missed) {
    const item = script?.items.find((i) => i.id === m.id);
    if (item === undefined) continue;
    const source = scenario.roles.find((r) => r.id === m.source)?.name ?? m.source;
    const the = /^the /i.test(source) ? `the ${source.slice(4)}` : `the ${source.charAt(0).toLowerCase()}${source.slice(1)}`;
    names[m.id] = `${KIND_NAME[item.kind]} on ${the}, ${clock(m.sentAt)}`;
  }
  for (const d of state.delivered) {
    const title = scenario.events.find((e) => e.id === d.id && e.type === "message_created")?.title;
    if (title !== undefined) names[d.id] = title;
  }
  if (script !== undefined) {
    const staff = scenario.roles.find((r) => r.id === "staff")?.name ?? "the staff member";
    const calls = state.entries.filter((e) => script.actions.find((a) => a.id === e.actionId)?.kind === "callStaff");
    calls.forEach((_, i) => {
      names[`call-${i + 1}`] = `Your call to ${staff}`;
      names[`answer-${i + 1}`] = `${staff}'s answer`;
    });
  }
  return names;
}

/** The night's Scenario plus one `decision` event per log entry. */
export function toReplayScenario(scenario: Scenario, script: DeskScript, state: NightState): Scenario {
  const decisions: SimEvent[] = state.entries.map((entry, n) => ({
    id: `d${n + 1}`,
    type: "decision",
    simTime: entry.at,
    audience: "ra",
    actor: "ra",
    title: script.actions.find((a) => a.id === entry.actionId)?.label ?? entry.actionId,
    body: "",
  }));
  return { ...scenario, events: [...scenario.events, ...decisions] };
}
