// The log a player makes by doing what the guide says, one step at a time.
// Pure. Used by tests and by the evidence script; the app never plays for the player.
import { currentStep } from "./guide";
import { applyAction, availableActions, foldNight } from "./night";
import type { DeskScript, NightLog } from "./types";

/**
 * For each guide step, take the action it names (or the first available action of
 * its kind); a log action writes down everything that has reached the player.
 * After the last step, wait until the night ends. Throws if the guide asks for
 * something the night does not offer, which would be a bug in the script.
 */
export function guidePath(script: DeskScript): NightLog {
  let log: NightLog = { v: 1, scenarioId: script.id, rev: script.rev, seed: script.seed, entries: [] };
  for (let n = 0; n < 100; n++) {
    const folded = foldNight(script, log);
    if (!folded.ok) throw new Error(folded.error.message);
    const state = folded.value;
    if (state.ended) return log;
    const options = availableActions(script, state);
    const step = currentStep(script, state);
    const action =
      step === null
        ? options.find((a) => a.kind === "wait") ?? options[0]
        : options.find((a) => (step.done.actionId === undefined || a.id === step.done.actionId) && (step.done.kind === undefined || a.kind === step.done.kind));
    if (action === undefined) throw new Error(`${script.id}: the guide asks for an action that is not offered`);
    const facts = action.kind === "log" ? state.delivered.map((d) => d.id) : undefined;
    const next = applyAction(script, log, action.id, facts === undefined ? {} : { facts });
    if (!next.ok) throw new Error(next.error.message);
    log = next.value;
  }
  throw new Error(`${script.id}: the night did not end`);
}
