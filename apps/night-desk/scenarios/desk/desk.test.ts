/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import type { Scenario } from "hindsight";
import type { DeskScript, NightLog } from "../../src/model/types";
import { applyAction, foldNight } from "../../src/model/night";
import { findNight, nights } from "../../src/nights";
import { formatClockSpan } from "../../src/model/clock-format";

const deskFiles = import.meta.glob(["./*.ts", "!./*.test.ts", "!./banned-words.ts"], { eager: true }) as Record<
  string,
  { default?: DeskScript }
>;
const scenarioFiles = import.meta.glob(["../*.ts", "!../*.test.ts"], { eager: true }) as Record<
  string,
  Record<string, unknown>
>;
const scenarios = new Map<string, Scenario>();
for (const mod of Object.values(scenarioFiles)) {
  for (const v of Object.values(mod)) scenarios.set((v as Scenario).id, v as Scenario);
}

describe("desk files", () => {
  it("finds at least one desk file, so the glob is working", () => {
    expect(Object.keys(deskFiles).length).toBeGreaterThan(0);
  });

  for (const [path, mod] of Object.entries(deskFiles)) {
    describe(path, () => {
      const script = mod.default as DeskScript;
      const scenario = scenarios.get(script?.id);

      it("default-exports a script with the same id as a scenario", () => {
        expect(script).toBeDefined();
        expect(scenario).toBeDefined();
      });

      it("has item ids that are message_created events", () => {
        const created = new Set(scenario!.events.filter((e) => e.type === "message_created").map((e) => e.id));
        for (const item of script.items) expect(created.has(item.id), item.id).toBe(true);
      });

      it("has distinct integer arrival minutes below endsAt", () => {
        const minutes = script.items.map((i) => i.at);
        for (const m of minutes) {
          expect(Number.isInteger(m)).toBe(true);
          expect(m).toBeGreaterThanOrEqual(0);
          expect(m).toBeLessThan(script.endsAt);
        }
        expect(new Set(minutes).size).toBe(minutes.length);
        expect(new Set(script.items.map((i) => i.id)).size).toBe(script.items.length);
      });

      it("has unique single-character keys and integer costs of at least 1", () => {
        const keys = script.actions.map((a) => a.key);
        for (const k of keys) expect(k).toHaveLength(1);
        expect(new Set(keys.map((k) => k.toLowerCase())).size).toBe(keys.length);
        expect(new Set(script.actions.map((a) => a.id)).size).toBe(script.actions.length);
        for (const a of script.actions) {
          expect(Number.isInteger(a.cost)).toBe(true);
          expect(a.cost).toBeGreaterThanOrEqual(1);
        }
      });

      it("has a callStaff action with no requires", () => {
        expect(script.actions.some((a) => a.kind === "callStaff" && a.requires === undefined)).toBe(true);
      });

      it("references only items and actions that exist", () => {
        const itemIds = new Set(script.items.map((i) => i.id));
        const actionIds = new Set(script.actions.map((a) => a.id));
        for (const a of script.actions) {
          if (a.requires !== undefined) expect(itemIds.has(a.requires), a.id).toBe(true);
        }
        for (const g of script.guide ?? []) {
          if (g.done.actionId !== undefined) expect(actionIds.has(g.done.actionId), g.id).toBe(true);
          if (g.done.kind !== undefined) {
            expect(script.actions.some((a) => a.kind === g.done.kind), g.id).toBe(true);
          }
        }
      });

      it("gives every action a second-person 'You did' line, every staff call an 'again' label and every away action a place", () => {
        const actionIds = new Set(script.actions.map((a) => a.id));
        for (const a of script.actions) {
          expect(a.did, a.id).toMatch(/^You [^.]+\./);
          if (a.kind === "callStaff") expect(a.again, a.id).toMatch(/ again$/);
          if (a.attention === "away") expect(a.place, a.id).toBeTruthy();
          if (a.after !== undefined) expect(actionIds.has(a.after), a.id).toBe(true);
        }
      });
      it("names every item as a fact by its content, and the night in one sentence with no tag slug", () => {
        for (const item of script.items) {
          expect(item.fact, item.id).toMatch(/^[A-Z0-9][^.]*, (from|in|at) [^.]+$/);
        }
        expect(script.summary).toMatch(/^[A-Z][^-]*\.$/);
        expect(script.summary.length).toBeLessThanOrEqual(100);
        for (const tag of script.tags.filter((t) => t.includes("-"))) expect(script.summary).not.toContain(tag);
      });
      it("places the night by clock time and states no length in minutes (Req 1.4)", () => {
        const minutes = /\b(\d+|[a-z]+(-[a-z]+)?) minutes? of\b|\b\d+ min\b/i;
        expect(script.summary).not.toMatch(minutes);
        expect(scenario!.summary).not.toMatch(minutes);
        expect(scenario!.summary).toContain(formatClockSpan(script.startClock, script.startClock + script.endsAt));
      });
      it("keeps the key hint true: number keys need something first, letter keys are always there", () => {
        for (const a of script.actions) {
          if (/^[0-9]$/.test(a.key)) expect(a.requires !== undefined || a.after !== undefined, a.id).toBe(true);
          else {
            expect(a.key, a.id).toMatch(/^[a-z]$/);
            expect([a.requires, a.after, a.once], a.id).toEqual([undefined, undefined, undefined]);
          }
        }
      });
      it("lists every action id as an option of the player's decision prompt", () => {
        const ids = new Set(scenario!.decisionPrompts.ra?.options.map((o) => o.id));
        for (const a of script.actions) expect(ids.has(a.id), a.id).toBe(true);
      });
    });
  }
});

describe("registry", () => {
  it("joins every desk file to a scenario, guided first", () => {
    expect(nights.length).toBe(Object.keys(deskFiles).length);
    expect(nights[0]?.script.guided).toBe(true);
    expect(findNight("guided-first-night")?.scenario.id).toBe("guided-first-night");
    expect(findNight("no-such-night")).toBeUndefined();
  });
});

describe("guided first night, played", () => {
  it("queues the chat message that arrives during the first action; without going to 206 nothing is lost", () => {
    const script = findNight("guided-first-night")!.script;
    let log: NightLog = { v: 1 as const, scenarioId: script.id, rev: script.rev, seed: script.seed, entries: [] };
    for (const id of ["read-text", "reply-chat", "wait", "wait", "wait", "wait", "wait", "wait"]) {
      const r = applyAction(script, log, id);
      expect(r.ok, id).toBe(true);
      if (r.ok) log = r.value;
    }
    const state = foldNight(script, log);
    expect(state.ok).toBe(true);
    if (!state.ok) return;
    const chat = state.value.delivered.find((d) => d.id === "i2");
    expect(chat).toMatchObject({ sentAt: 3, deliveredAt: 5 });
    expect(state.value.missed).toEqual([]);
    expect(state.value.ended).toBe(true);
  });
  it("offers Go to 206 only once the chat is answered (guide step 3)", () => {
    const script = findNight("guided-first-night")!.script;
    const empty: NightLog = { v: 1 as const, scenarioId: script.id, rev: script.rev, seed: script.seed, entries: [] };
    const read = applyAction(script, empty, "read-text");
    if (!read.ok) throw new Error(read.error.message);
    expect(applyAction(script, read.value, "go-206")).toMatchObject({ ok: false, error: { kind: "unmet-after" } });
    const chat = applyAction(script, read.value, "reply-chat");
    if (!chat.ok) throw new Error(chat.error.message);
    expect(applyAction(script, chat.value, "go-206").ok).toBe(true);
  });
});

describe("the guided night's summary", () => {
  it("says the chat message reaches the floor chat, not the duty phone", () => {
    const summary = findNight("guided-first-night")!.scenario.summary ?? "";
    expect(summary).toContain("floor chat");
    expect(summary).not.toMatch(/chat message[^.]*duty phone/i);
    expect(summary).not.toMatch(/Twenty minutes/);
  });
});
