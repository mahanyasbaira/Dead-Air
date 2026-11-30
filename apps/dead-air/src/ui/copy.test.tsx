// @vitest-environment jsdom
/**
 * Copy (consoles 4.4, 4.5, 4.7, 1.5, 3.9). The scenario, its brief and every
 * screen a player reaches carry none of the first prototype's words, never say
 * "sim-minute", and name the roles Booth and Tower. The drill notice appears on
 * the start screen only.
 */
/// <reference types="vite/client" />
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { staticOnChannel9 } from "../scenarios/static-on-channel-9";
import type { Synth } from "./fx/audio";
import type { TransportEvent, TransportFrame } from "../transport/types";
import { RunHost } from "./shell/RunHost";
import { DRILL_MARKER } from "./shell/Entry";
import { PLACEHOLDER } from "./consoles/booth/ComposerForm";
import { App } from "./App";

afterEach(cleanup);

const BANNED = [/\(fictional\)/i, /pretend/i, /make-believe/i, /discussion only/i, /not policy/i, /sim-minute/i, /sim-min\b/i];
const OLD_ROLES = [/\bDispatch\b/, /Field Lead/];

function offending(text: string): string[] {
  return [...BANNED, ...OLD_ROLES].filter((re) => re.test(text)).map(String);
}

const brief = Object.values(import.meta.glob("../../scenarios/briefs/static-on-channel-9.md", { eager: true, query: "?raw", import: "default" }) as Record<string, string>)[0] ?? "";

describe("scenario copy", () => {
  it("has none of the banned words or old role names, in the scenario or its brief", () => {
    expect(offending(JSON.stringify(staticOnChannel9))).toEqual([]);
    expect(brief).toContain("dispatch: Booth");
    expect(offending(brief)).toEqual([]);
  });

  it("names the roles Booth and Tower and speaks to the player as you", () => {
    expect(staticOnChannel9.roles.map((r) => r.name)).toEqual(["Booth", "Tower"]);
    for (const r of staticOnChannel9.roles) expect(r.blurb).toMatch(/^You /);
  });

  it("keeps every partner message within 64 bytes", () => {
    for (const e of staticOnChannel9.events.filter((x) => x.type === "message_created")) {
      const quoted = /"([^"]+)"/.exec(e.body)?.[1] ?? e.title;
      expect(new TextEncoder().encode(quoted).length).toBeLessThanOrEqual(64);
    }
  });
});

function fake() {
  const listeners = new Set<(e: TransportEvent) => void>();
  return {
    mode: "idle" as const,
    send(_f: TransportFrame) {},
    on(l: (e: TransportEvent) => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    close() {},
  };
}
const synth: Synth = { carrierOn() {}, carrierOff() {}, chirp() {} };
const memory = () => {
  const d = new Map<string, string>();
  return { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v), removeItem: (k: string) => void d.delete(k) };
};

describe("rendered copy", () => {
  it.each([["Booth"], ["Tower"]])("is clean on every screen as %s, with the notice on the start screen only", async (role) => {
    const user = userEvent.setup();
    render(<RunHost storage={memory()} createScripted={fake} createSynth={() => synth} schedule={() => () => {}} />);
    const seen: string[] = [];
    const page = () => document.body.textContent ?? "";

    seen.push(page());
    expect(screen.getByText(DRILL_MARKER)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Solo" }));
    seen.push(page());
    expect(screen.getByRole("button", { name: "Booth" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Tower" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: role }));
    seen.push(page());
    expect(screen.getByPlaceholderText(PLACEHOLDER)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "See the replay" }));
    seen.push(page());
    await user.click(screen.getByRole("button", { name: "End the drill" }));
    seen.push(page());

    for (const text of seen) expect(offending(text)).toEqual([]);
    for (const text of seen.slice(1)) expect(text).not.toContain(DRILL_MARKER);
  });

  it("is clean in the prototype view too", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(offending(document.body.textContent ?? "")).toEqual([]);
    await user.click(screen.getByRole("button", { name: /start the exercise/i }));
    expect(offending(document.body.textContent ?? "")).toEqual([]);
  });

  it("uses the placeholder from the requirement", () => {
    expect(PLACEHOLDER).toBe("e.g. Wind picking up at the stage");
  });
});
