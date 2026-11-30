// Feature: night-desk, Property 11: The guided night along the guide loses exactly one message
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import script from "../../scenarios/desk/guided-first-night";
import { intervalsFromLog } from "./attention";
import { guidePath } from "./guided-path";
import { applyAction, availableActions, foldNight } from "./night";
import type { DeskScript, NightLog } from "./types";

const LOST = "i3";
const lostAt = script.items.find((i) => i.id === LOST)!.at;

const withSeed = (seed: number): DeskScript => ({ ...script, seed });

describe("Property 11: the guided night teaches one loss", () => {
  it("along the guide, for every seed, exactly one item is missed: Sam's text, while away at 206", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const s = withSeed(seed);
        const log = guidePath(s);
        const folded = foldNight(s, log);
        expect(folded.ok).toBe(true);
        if (!folded.ok) return;
        const state = folded.value;
        expect(state.ended).toBe(true);
        expect(state.missed.map((m) => m.id)).toEqual([LOST]);
        expect(state.missed[0]?.reason).toBe("away");
        const away = intervalsFromLog(s, log).filter((iv) => iv.attention === "away");
        expect(away.some((iv) => iv.start < lostAt && lostAt < iv.end)).toBe(true);
        expect(log.entries.map((e) => e.actionId)).toContain("go-206");
      }),
      { numRuns: 200 },
    );
  });

  it("for every seed and any valid sequence, only Sam's text can be lost, and exactly when an away interval covers it", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.array(fc.nat(50), { maxLength: 40 }),
        (seed, picks) => {
          const s = withSeed(seed);
          let log: NightLog = { v: 1, scenarioId: s.id, rev: s.rev, seed: s.seed, entries: [] };
          for (const pick of picks) {
            const folded = foldNight(s, log);
            if (!folded.ok) throw new Error(folded.error.message);
            const options = availableActions(s, folded.value);
            if (options.length === 0) break;
            const action = options[pick % options.length]!;
            const facts = action.kind === "log" ? folded.value.delivered.map((d) => d.id) : undefined;
            const next = applyAction(s, log, action.id, facts === undefined ? {} : { facts });
            if (!next.ok) throw new Error(next.error.message);
            log = next.value;
          }
          const folded = foldNight(s, log);
          if (!folded.ok) throw new Error(folded.error.message);
          const state = folded.value;
          for (const m of state.missed) expect(m.id).toBe(LOST);
          const covered = intervalsFromLog(s, log).some(
            (iv) => iv.attention === "away" && iv.start < lostAt && lostAt < iv.end,
          );
          if (state.now >= lostAt) expect(state.missed.length === 1).toBe(covered);
        },
      ),
      { numRuns: 200 },
    );
  });
});
