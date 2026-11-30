import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { sentItems, type SentState } from "./sent";
import type { ConsoleLogEntry } from "./types";

const ROLES = ["dispatch", "field"] as const;
const IDS = ["a", "b", "c", "d", "e"];

const entryArb: fc.Arbitrary<ConsoleLogEntry> = fc.oneof(
  fc.record({
    id: fc.constantFrom(...IDS),
    sender: fc.constantFrom(...ROLES),
    recipient: fc.constantFrom(...ROLES),
    sendTime: fc.nat({ max: 6 }),
    bytes: fc.nat({ max: 64 }),
    text: fc.option(fc.string({ maxLength: 10 }), { nil: undefined }),
  }).map(({ text, ...s }) => ({ kind: "send" as const, send: text === undefined ? s : { ...s, text } })),
  fc.record({
    kind: fc.constantFrom("received" as const, "garbled" as const, "collision" as const),
    simTime: fc.nat({ max: 6 }),
    sender: fc.constantFrom(...ROLES),
    recipient: fc.constantFrom(...ROLES),
    id: fc.option(fc.constantFrom(...IDS), { nil: undefined }),
  }).map(({ id, ...e }) => ({ kind: "wire" as const, event: id === undefined ? e : { ...e, id } })),
  fc.nat({ max: 6 }).map((simTime) => ({ kind: "advance" as const, simTime })),
);

const STATES: readonly SentState[] = ["on-air", "arrived", "damaged", "collided", "lost", "sent"];

describe("sentItems", () => {
  // Feature: consoles, Property 8: The Sent list is total and agrees with the log
  // **Validates: Requirements 4.6**
  it("gives one item per own send id, in order, each with the state the log says", () => {
    fc.assert(
      fc.property(
        fc.array(entryArb, { maxLength: 20 }),
        fc.constantFrom(...ROLES),
        fc.boolean(),
        fc.boolean(),
        (log, role, onAir, knowsOutcome) => {
          const items = sentItems(log, role, { onAir, knowsOutcome });
          const ownIds: string[] = [];
          for (const e of log) {
            if (e.kind === "send" && e.send.sender === role && !ownIds.includes(e.send.id)) ownIds.push(e.send.id);
          }
          expect(items.map((i) => i.id)).toEqual(ownIds);
          items.forEach((item, n) => {
            expect(STATES).toContain(item.state);
            const first = log.find((e) => e.kind === "wire" && e.event.id === item.id);
            const send = log.find((e) => e.kind === "send" && e.send.id === item.id && e.send.sender === role);
            if (first && first.kind === "wire") {
              const want = { received: "arrived", garbled: "damaged", collision: "collided" }[first.event.kind];
              expect(item.state).toBe(want);
            } else if (onAir && n === items.length - 1) {
              expect(item.state).toBe("on-air");
            } else {
              expect(item.state).toBe(knowsOutcome ? "lost" : "sent");
            }
            if (item.state === "on-air") expect(n).toBe(items.length - 1);
            if (send && send.kind === "send" && send.send.text !== undefined) expect(item.text).toBe(send.send.text);
            if (send && send.kind === "send" && send.send.text === undefined) expect(item.text).toContain(String(send.send.bytes));
          });
        },
      ),
      { numRuns: 200 },
    );
  });

  it("names the player's own words and the outcome", () => {
    const log: ConsoleLogEntry[] = [
      { kind: "send", send: { id: "field-0", sender: "field", recipient: "dispatch", sendTime: 1, bytes: 9, text: "Gust here" } },
      { kind: "wire", event: { kind: "received", id: "field-0", simTime: 3, sender: "field", recipient: "dispatch" } },
      { kind: "send", send: { id: "field-1", sender: "field", recipient: "dispatch", sendTime: 4, bytes: 5, text: "Again" } },
    ];
    expect(sentItems(log, "field", { onAir: true, knowsOutcome: true })).toEqual([
      { id: "field-0", text: "Gust here", sendTime: 1, state: "arrived" },
      { id: "field-1", text: "Again", sendTime: 4, state: "on-air" },
    ]);
    expect(sentItems(log, "field", { onAir: false, knowsOutcome: false })[1].state).toBe("sent");
  });
});
