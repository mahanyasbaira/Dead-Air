// @vitest-environment jsdom
/**
 * Hear it screen (consoles 1.2, 1.3). The runner is a fake that the test drives
 * step by step; the screen must show only what the runner reports.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { HearItOptions, HearItReason, HearItResult, RunHearIt } from "../../transport/hear-it-types";
import { HEAR_IT_MESSAGE, HearIt, REASON_SENTENCE } from "./HearIt";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function preferReducedMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduce"),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const bytes = (s: string) => new TextEncoder().encode(s);

function controlled() {
  let options: HearItOptions | null = null;
  let finish: (r: HearItResult) => void = () => {};
  const run: RunHearIt = vi.fn((o: HearItOptions) => {
    options = o;
    return new Promise<HearItResult>((resolve) => {
      finish = resolve;
    });
  });
  return {
    run,
    opts: () => options as unknown as HearItOptions,
    finish: async (r: HearItResult) => {
      await act(async () => finish(r));
    },
  };
}

function show(run: RunHearIt, extra: { muted?: boolean } = {}) {
  const onSolo = vi.fn();
  const onBack = vi.fn();
  const view = (muted: boolean) => (
    <HearIt run={run} isMuted={() => muted} muted={muted} onSolo={onSolo} onBack={onBack} />
  );
  const { rerender } = render(view(extra.muted ?? false));
  return { onSolo, onBack, user: userEvent.setup(), setMuted: (m: boolean) => rerender(view(m)) };
}

describe("HearIt", () => {
  it("sends the short message and shows the bytes as they are decoded", async () => {
    const c = controlled();
    show(c.run);
    expect(new TextDecoder().decode(c.opts().message)).toBe(HEAR_IT_MESSAGE);
    expect(screen.getByText("Line: quiet")).toBeVisible();
    expect(screen.getByText("Nothing decoded yet.")).toBeVisible();
    act(() => c.opts().onProgress({ kind: "line", state: "sending" }));
    expect(screen.getByText("Line: sending")).toBeVisible();
    act(() => {
      c.opts().onProgress({ kind: "line", state: "receiving" });
      c.opts().onProgress({ kind: "bytes", bytes: bytes("Wind"), expected: 29 });
    });
    expect(screen.getByText("Line: receiving")).toBeVisible();
    expect(screen.getByLabelText("Decoded so far: Wind")).toBeVisible();
    expect(screen.getByText("4 of 29 characters")).toBeVisible();
    await c.finish({ kind: "heard", channel: "sound", payload: bytes(HEAR_IT_MESSAGE), undecodable: [] });
    expect(screen.getByRole("status")).toHaveTextContent(
      "The message crossed from the speaker to the microphone, every character intact.",
    );
    expect(screen.getByText("Line: quiet")).toBeVisible();
  });

  it("marks unreadable characters and counts them", async () => {
    const c = controlled();
    show(c.run);
    await c.finish({ kind: "heard", channel: "sound", payload: bytes("Wind"), undecodable: [1] });
    expect(screen.getByRole("status")).toHaveTextContent("1 of 4 characters could not be read.");
  });

  it.each(Object.keys(REASON_SENTENCE) as HearItReason[])("says why it used the simulated line: %s", async (reason) => {
    const c = controlled();
    show(c.run);
    await c.finish({ kind: "heard", channel: "simulated", payload: bytes("Hi"), undecodable: [], reason });
    expect(screen.getByText(REASON_SENTENCE[reason])).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("over the simulated line");
  });

  it("passes the mute state to the runner", () => {
    const c = controlled();
    show(c.run, { muted: true });
    expect(c.opts().isMuted()).toBe(true);
  });

  it("aborts the run on Back and on Escape, and offers Solo", async () => {
    const c = controlled();
    const { onBack, onSolo, user } = show(c.run);
    const signal = c.opts().signal;
    await user.keyboard("{Escape}");
    expect(onBack).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Try Solo" }));
    expect(onSolo).toHaveBeenCalledTimes(1);
    cleanup();
    expect(signal.aborted).toBe(true);
  });

  it("says plainly when nothing came through", async () => {
    const c = controlled();
    show(c.run);
    await c.finish({ kind: "failed", channel: "simulated", reason: "timeout" });
    expect(screen.getByRole("status")).toHaveTextContent("The message did not come through.");
    expect(screen.getByText(REASON_SENTENCE.timeout)).toBeVisible();
  });
  it("shows a level strip only while the line is busy, and announces the line state once", async () => {
    const c = controlled();
    show(c.run);
    expect(document.querySelector(".level-strip svg")).toBeNull();
    act(() => {
      c.opts().onProgress({ kind: "line", state: "sending" });
      c.opts().onProgress({ kind: "level", measured: true, dbfs: -30 });
      c.opts().onProgress({ kind: "level", measured: true, dbfs: -12 });
    });
    // The words "Line: sending" are printed above the strip, so the strip is not named again.
    expect(screen.getAllByText("Line: sending")).toHaveLength(1);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByLabelText("Line: sending")).toBeNull();
    expect(document.querySelector(".level-strip svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(document.querySelector("polyline")?.getAttribute("points")).toBe("0,8 320,3.2");
    await c.finish({ kind: "heard", channel: "sound", payload: bytes(HEAR_IT_MESSAGE), undecodable: [] });
    expect(document.querySelector(".level-strip svg")).toBeNull();
  });

  it("words a quiet microphone as what was observed, not as a cause", async () => {
    const c = controlled();
    show(c.run);
    await c.finish({ kind: "heard", channel: "simulated", payload: bytes("Hi"), undecodable: [], reason: "self-cancelled" });
    expect(
      screen.getByText(
        "The microphone did not pick up the speaker (some devices remove their own sound from the microphone), so the message went over the simulated line instead.",
      ),
    ).toBeVisible();
    expect(screen.queryByText(/This device removes its own speaker/)).toBeNull();
  });

  it("after a failed run marks every character it decoded as unreadable", async () => {
    const c = controlled();
    show(c.run);
    act(() => c.opts().onProgress({ kind: "bytes", bytes: bytes("Wind"), expected: 29 }));
    expect(screen.getByLabelText("Decoded so far: Wind")).toBeVisible();
    await c.finish({ kind: "failed", channel: "sound", reason: "unavailable" });
    expect(screen.queryByText("W")).toBeNull();
    expect(screen.queryByLabelText(/Wind/)).toBeNull();
    expect(screen.getByLabelText("Decoded so far: \u00B7\u00B7\u00B7\u00B7")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("The message did not come through.");
  });

  it("marks the decoded characters unreadable when the runner rejects", async () => {
    let fail: (e: unknown) => void = () => {};
    let opts: HearItOptions | null = null;
    const run: RunHearIt = (o) => {
      opts = o;
      return new Promise((_, reject) => (fail = reject));
    };
    show(run);
    act(() => (opts as unknown as HearItOptions).onProgress({ kind: "bytes", bytes: bytes("Wi"), expected: 29 }));
    await act(async () => fail(new Error("audio closed")));
    expect(screen.getByLabelText("Decoded so far: \u00B7\u00B7")).toBeVisible();
    expect(screen.queryByLabelText(/Wi$/)).toBeNull();
  });

  it("aborts the mute signal when mute turns on mid-run, and not before", () => {
    const c = controlled();
    const { setMuted } = show(c.run);
    const mute = c.opts().muteSignal as AbortSignal;
    expect(mute.aborted).toBe(false);
    act(() => c.opts().onProgress({ kind: "line", state: "sending" }));
    setMuted(true);
    expect(mute.aborted).toBe(true);
    expect(c.opts().signal.aborted).toBe(false);
  });
  it("under reduced motion shows the characters at once with the result", async () => {
    preferReducedMotion(true);
    const c = controlled();
    show(c.run);
    act(() => {
      c.opts().onProgress({ kind: "line", state: "receiving" });
      c.opts().onProgress({ kind: "bytes", bytes: bytes("Wind"), expected: 29 });
    });
    expect(screen.queryByLabelText("Decoded so far: Wind")).toBeNull();
    expect(screen.getByText("Decoding.")).toBeVisible();
    expect(screen.getByText("4 of 29 characters")).toBeVisible();
    await c.finish({ kind: "heard", channel: "sound", payload: bytes(HEAR_IT_MESSAGE), undecodable: [] });
    expect(screen.getByLabelText(`Decoded so far: ${HEAR_IT_MESSAGE}`)).toBeVisible();
  });
});
