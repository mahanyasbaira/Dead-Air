// @vitest-environment jsdom
/**
 * RunHost, Batch 5 (consoles 1.6, 1.7, 4.4 to 4.6, 4.8, 4.9, 4.11, 6.4).
 * Drives the real components through roles and visible text, with a fake
 * transport, a fake storage and a manual scheduler (no real timers).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Synth } from "../fx/audio";
import type { LevelReading, PartialDecode, TransportEvent, TransportFrame, TransportMode } from "../../transport/types";
import type { HearItResult, RunHearIt } from "../../transport/hear-it-types";
import { RunHost, type RunHostProps } from "./RunHost";
import { BUSY_LINE } from "./RunHost";
import { ENDED_KEY, RESUMED_LINE, TIME_LINE } from "./RunHost.model";
import { STORAGE_KEY, restore } from "./persist";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const bytes = (s: string) => new TextEncoder().encode(s);

function makeFake() {
  const listeners = new Set<(e: TransportEvent) => void>();
  const levels = new Set<(r: LevelReading) => void>();
  const partials = new Set<(p: PartialDecode) => void>();
  const f = {
    onLevel(l: (r: LevelReading) => void) {
      levels.add(l);
      return () => void levels.delete(l);
    },
    onPartial(l: (p: PartialDecode) => void) {
      partials.add(l);
      return () => void partials.delete(l);
    },
    level(r: LevelReading) {
      act(() => [...levels].forEach((l) => l(r)));
    },
    partial(p: PartialDecode) {
      act(() => [...partials].forEach((l) => l(p)));
    },
    mode: "idle" as TransportMode,
    sent: [] as TransportFrame[],
    send(frame: TransportFrame) {
      f.sent.push(frame);
    },
    on(l: (e: TransportEvent) => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    close() {},
    emit(e: TransportEvent) {
      act(() => [...listeners].forEach((l) => l(e)));
    },
  };
  return f;
}

function makeStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: vi.fn((k: string) => data.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void data.set(k, v)),
    removeItem: vi.fn((k: string) => void data.delete(k)),
  };
}

function manualScheduler() {
  const q: { fn: () => void; cancelled: boolean }[] = [];
  return {
    schedule: (fn: () => void) => {
      const t = { fn, cancelled: false };
      q.push(t);
      return () => {
        t.cancelled = true;
      };
    },
    fire: () => act(() => q.splice(0).filter((t) => !t.cancelled).forEach((t) => t.fn())),
  };
}

const synth: Synth = { carrierOn() {}, carrierOff() {}, chirp() {} };

function setup(extra: Partial<RunHostProps> = {}) {
  const fakes: ReturnType<typeof makeFake>[] = [];
  const storage = (extra.storage as ReturnType<typeof makeStorage> | undefined) ?? makeStorage();
  const clock = manualScheduler();
  const view = render(
    <RunHost
      storage={storage}
      schedule={clock.schedule}
      createScripted={() => {
        const f = makeFake();
        fakes.push(f);
        return f;
      }}
      createSynth={() => synth}
      {...extra}
    />,
  );
  return { fakes, storage, clock, user: userEvent.setup(), ...view };
}

async function toConsole(user: ReturnType<typeof userEvent.setup>, role = /Booth/) {
  await user.click(screen.getByRole("button", { name: "Solo" }));
  await user.click(screen.getByRole("button", { name: role }));
}

describe("RunHost console copy (consoles 4.4, 4.5, 4.11, 6.4)", () => {
  it("shows Minute N of M, says how time moves once, and keeps the live line inside the console", async () => {
    const { user } = setup();
    await toConsole(user);
    expect(screen.getByText("Minute 0 of 6.")).toBeVisible();
    expect(screen.getAllByText(TIME_LINE)).toHaveLength(1);
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("status"));
    expect(screen.getByText("Line: quiet")).toBeVisible();
  });

  it("names the sender by role, never by id", async () => {
    const { user, fakes } = setup();
    await toConsole(user);
    fakes[0].emit({ kind: "received", simTime: 1, sender: "field", recipient: "dispatch", payload: bytes("Gust") });
    expect(screen.getByText("From Tower")).toBeVisible();
    expect(screen.queryByText(/From field/)).toBeNull();
  });
});

describe("RunHost Sent list (consoles 4.6)", () => {
  it("lists your own words with on air, then arrived", async () => {
    const { user, fakes } = setup();
    await toConsole(user);
    const fake = fakes[0];
    fake.mode = "transmitting";
    await user.type(screen.getByLabelText("Message"), "Gust here{Enter}");
    const sent = screen.getByRole("region", { name: "Sent" });
    expect(within(sent).getByText("Gust here")).toBeVisible();
    expect(within(sent).getByText("On air")).toBeVisible();
    fake.mode = "idle";
    fake.emit({ kind: "received", id: "dispatch-0", simTime: 2, sender: "dispatch", recipient: "field", payload: bytes("Gust here") });
    expect(within(screen.getByRole("region", { name: "Sent" })).getByText("Arrived")).toBeVisible();
  });

  it("says Lost in Solo when the line went quiet and nothing came of the send", async () => {
    const { user } = setup();
    await toConsole(user);
    await user.type(screen.getByLabelText("Message"), "Hello{Enter}");
    expect(within(screen.getByRole("region", { name: "Sent" })).getByText("Lost")).toBeVisible();
  });
});

describe("RunHost Next minute (consoles 4.8)", () => {
  it("is offered after the wait with nothing arriving, moves to the next beat by key N, and is saved", async () => {
    const { user, clock, storage } = setup();
    await toConsole(user);
    expect(screen.queryByRole("button", { name: "Next minute" })).toBeNull();
    clock.fire();
    expect(screen.getByRole("button", { name: "Next minute" })).toHaveAttribute("aria-keyshortcuts", "N");
    await user.keyboard("n");
    expect(screen.getByText("Minute 1 of 6.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Next minute" })).toBeNull();
    const r = restore(storage.data.get(STORAGE_KEY) ?? null);
    expect(r.ok && r.run.log.some((e) => e.kind === "advance" && e.simTime === 1)).toBe(true);
  });

  it("is not offered at the last beat", async () => {
    const { user, clock, fakes } = setup();
    await toConsole(user);
    fakes[0].emit({ kind: "received", simTime: 6, sender: "field", recipient: "dispatch", payload: bytes("End") });
    clock.fire();
    expect(screen.queryByRole("button", { name: "Next minute" })).toBeNull();
  });
});

describe("RunHost ending early (consoles 4.9, 1.7)", () => {
  it("asks first, keeps going on Escape, and ends on End the drill", async () => {
    const { user } = setup();
    await toConsole(user);
    await user.click(screen.getByRole("button", { name: "See the replay" }));
    const question = screen.getByText("End the drill at minute 0?");
    expect(question).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByText("End the drill at minute 0?")).toBeNull();
    expect(screen.getByRole("button", { name: "See the replay" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "See the replay" }));
    await user.click(screen.getByRole("button", { name: "Keep going" }));
    expect(screen.getByRole("heading", { name: "What you know" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "See the replay" }));
    await user.click(screen.getByRole("button", { name: "End the drill" }));
    expect(screen.getByRole("heading", { name: "The drill was ended early" })).toBeVisible();
  });

  it("reopens the replay of an ended drill on reload, and Run again clears it", async () => {
    const storage = makeStorage();
    const first = setup({ storage });
    await toConsole(first.user);
    first.fakes[0].emit({ kind: "received", simTime: 1, sender: "field", recipient: "dispatch", payload: bytes("Gust") });
    await first.user.click(screen.getByRole("button", { name: "See the replay" }));
    await first.user.click(screen.getByRole("button", { name: "End the drill" }));
    expect(storage.data.get(ENDED_KEY)).toBe("1");
    first.unmount();

    const second = setup({ storage });
    expect(screen.getByRole("heading", { name: "The drill was ended early" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "What you know" })).toBeNull();
    await second.user.click(screen.getByRole("button", { name: "Run again" }));
    expect(screen.getByRole("heading", { level: 1, name: "Dead Air" })).toBeVisible();
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(storage.data.has(ENDED_KEY)).toBe(false);
  });
});

describe("RunHost resume (consoles 1.6)", () => {
  it("says the run was resumed, with Start over beside it, which clears the save", async () => {
    const storage = makeStorage();
    const first = setup({ storage });
    await toConsole(first.user);
    first.fakes[0].emit({ kind: "received", simTime: 1, sender: "field", recipient: "dispatch", payload: bytes("Gust") });
    first.unmount();

    const second = setup({ storage });
    const notice = screen.getByRole("region", { name: "Saved run" });
    expect(within(notice).getByText(RESUMED_LINE)).toBeVisible();
    expect(screen.getByText("Gust")).toBeVisible();
    await second.user.click(within(notice).getByRole("button", { name: "Start over" }));
    expect(screen.getByRole("heading", { level: 1, name: "Dead Air" })).toBeVisible();
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });
});

describe("RunHost Hear it (consoles 1.1, 1.2)", () => {
  it("offers Hear it first when a runner exists, opens its screen, and goes back on Escape", async () => {
    const result: HearItResult = { kind: "heard", channel: "simulated", payload: bytes("Hi"), undecodable: [], reason: "muted" };
    const run: RunHearIt = vi.fn(async ({ onProgress }) => {
      onProgress({ kind: "bytes", bytes: bytes("H"), expected: 2 });
      return result;
    });
    const { user } = setup({ createHearIt: () => run });
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons.slice(0, 3)).toEqual(["Mute", "Hear it", "Solo"]);
    await user.click(screen.getByRole("button", { name: "Hear it" }));
    expect(screen.getByRole("heading", { level: 1, name: "Hear it" })).toHaveFocus();
    expect(await screen.findByText(/crossed over the simulated line/)).toBeVisible();
    expect(run).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { level: 1, name: "Dead Air" })).toBeVisible();
  });

  it("goes from Hear it straight to a Solo run", async () => {
    const run: RunHearIt = async () => ({ kind: "failed", channel: "simulated", reason: "unavailable" });
    const { user } = setup({ createHearIt: () => run });
    await user.click(screen.getByRole("button", { name: "Hear it" }));
    await user.click(screen.getByRole("button", { name: "Try Solo" }));
    expect(screen.getByRole("heading", { name: "Choose your role" })).toBeVisible();
  });
});
describe("RunHost level strip and partial text (consoles 3.6, 3.7)", () => {
  it("shows the strip while sending and keeps its row when the line is quiet", async () => {
    const { user, fakes } = setup();
    await toConsole(user);
    const strip = () => document.querySelector(".level-strip svg");
    expect(strip()).toBeNull();
    const fake = fakes[0];
    fake.mode = "transmitting";
    await user.type(screen.getByLabelText("Message"), "Gust{Enter}");
    fake.level({ measured: false, carrier: true });
    fake.level({ measured: false, carrier: true });
    // The Booth prints "Line: sending" in words, so the strip is not named again.
    expect(screen.getAllByText("Line: sending")).toHaveLength(1);
    expect(screen.queryByRole("img", { name: /^Line:/ })).toBeNull();
    expect(strip()?.getAttribute("aria-hidden")).toBe("true");
    expect(document.querySelector("polyline")?.getAttribute("points")).toBe("0,8 320,8");
    fake.mode = "idle";
    fake.emit({ kind: "received", id: "dispatch-0", simTime: 2, sender: "dispatch", recipient: "field", payload: bytes("Gust") });
    expect(strip()).toBeNull();
    expect(document.querySelector(".level-strip")).not.toBeNull();
  });
  it("names the strip by the line state on the Tower, which prints no line words", async () => {
    const { user, fakes } = setup();
    await toConsole(user, /Tower/);
    const fake = fakes[0];
    fake.mode = "transmitting";
    await user.click(within(screen.getByRole("group", { name: "Pager keys" })).getByRole("button", { name: "Send" }));
    fake.level({ measured: false, carrier: true });
    expect(screen.getByRole("img", { name: "Line: sending" })).toBeInTheDocument();
  });
  it("under reduced motion draws the console strip from readings that arrive after the state change", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const { user, fakes } = setup();
    await toConsole(user);
    const fake = fakes[0];
    fake.mode = "transmitting";
    await user.type(screen.getByLabelText("Message"), "Gust{Enter}");
    fake.level({ measured: true, dbfs: -60 });
    fake.level({ measured: true, dbfs: 0 });
    const first = document.querySelector("polyline")?.getAttribute("points");
    expect(first).toBe("0,16 320,16");
    fake.level({ measured: true, dbfs: -30 });
    expect(document.querySelector("polyline")?.getAttribute("points")).toBe(first);
  });
  it("sending while a message is still arriving removes the fragment and says the line was busy", async () => {
    const { user, fakes } = setup();
    await toConsole(user);
    const fake = fakes[0];
    fake.partial({ sender: "field", bytes: bytes("Wind pi"), expected: 29 });
    expect(screen.getByText("Wind pi")).toBeVisible();
    expect(screen.getByText("Line: receiving")).toBeVisible();
    fake.mode = "transmitting";
    await user.type(screen.getByLabelText("Message"), "Gust{Enter}");
    expect(screen.queryByText("Wind pi")).toBeNull();
    expect(screen.queryByText("7 of 29 characters")).toBeNull();
    expect(screen.queryByText("Line: receiving")).toBeNull();
    expect(screen.getByText("Line: sending")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(BUSY_LINE);
    fake.mode = "idle";
    // The acoustic transport reports the dropped burst as a collision.
    fake.emit({ kind: "collision", simTime: 1, sender: "field", recipient: "dispatch" });
    expect(screen.getByText("Collision. Both messages were lost.")).toBeVisible();
    expect(screen.queryByText("Line: receiving")).toBeNull();
  });
  it("fills in a burst as it decodes on the Booth, then the outcome replaces it", async () => {
    const { user, fakes } = setup();
    await toConsole(user);
    const fake = fakes[0];
    fake.partial({ sender: "field", bytes: bytes("Gu"), expected: 4 });
    expect(screen.getByText("Gu")).toBeVisible();
    expect(screen.getByText("2 of 4 characters")).toBeVisible();
    expect(screen.getByText("Line: receiving")).toBeVisible();
    expect(screen.getByText(/Still arriving, not checked\./)).toBeVisible();
    fake.partial({ sender: "field", bytes: bytes("Gust"), expected: 4 });
    expect(screen.getByText("4 of 4 characters")).toBeVisible();
    fake.emit({ kind: "received", simTime: 1, sender: "field", recipient: "dispatch", payload: bytes("Gust") });
    expect(screen.queryByText("4 of 4 characters")).toBeNull();
    expect(screen.getByText("Gust")).toBeVisible();
  });
  it("under reduced motion shows no partial text: the message appears whole with its outcome", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const { user, fakes } = setup();
    await toConsole(user);
    fakes[0].partial({ sender: "field", bytes: bytes("Gu"), expected: 4 });
    expect(screen.queryByText("2 of 4 characters")).toBeNull();
    fakes[0].emit({ kind: "received", simTime: 1, sender: "field", recipient: "dispatch", payload: bytes("Gust") });
    expect(screen.getByText("Gust")).toBeVisible();
  });
  it("repeats no sound line above the replay, where nothing plays", async () => {
    const { user, clock } = setup();
    await toConsole(user);
    await user.type(screen.getByLabelText("Message"), "Gust{Enter}");
    clock.fire();
    expect(screen.getByText("Carrier tone off.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "See the replay" }));
    await user.click(screen.getByRole("button", { name: "End the drill" }));
    expect(screen.queryByText("Carrier tone off.")).toBeNull();
  });
});
