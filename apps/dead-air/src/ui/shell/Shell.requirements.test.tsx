// @vitest-environment jsdom
/**
 * Requirements 1.5 and 6.1 across modes and phases (consoles 11.4, Batch 5).
 *
 * Req 1.1 is pinned in Entry.test.tsx ("offers three modes, each with a name and
 * one sentence") and Req 1.2 in RunHost.test.tsx ("reaches the first beat in two
 * clicks in Solo"). This file checks, in every mode, that the mute control is
 * visible on every screen (Entry, role choice, console, replay) and that the
 * drill notice is on Entry and on no other screen (consoles 1.5).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAudioBus, type Synth } from "../fx/audio";
import type { Transport } from "../../transport/types";
import type { MediaDevicesLike } from "../../transport/select";
import { RunHost } from "./RunHost";
import { DRILL_MARKER } from "./Entry";

afterEach(cleanup);

function fakeTransport(): Transport {
  return { mode: "idle", send() {}, on: () => () => {}, close() {} };
}

const synth: Synth = { carrierOn() {}, carrierOff() {}, chirp() {} };
const storage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};
const mediaDevices: MediaDevicesLike = {
  getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop() {} }] }),
};

function expectMute(notice: boolean) {
  if (notice) expect(screen.getByText(DRILL_MARKER)).toBeVisible();
  else expect(screen.queryByText(DRILL_MARKER)).toBeNull();
  expect(screen.getByRole("button", { name: "Mute" })).toBeVisible();
}

describe("drill notice on Entry only, mute control on every screen", () => {
  it.each([
    ["Solo", "Solo"],
    ["Two tabs", "Two tabs"],
    ["acoustic", "Two devices (experimental)"],
  ])("in %s: notice at Entry only, mute at Entry, role choice, console and replay", async (_label, button) => {
    const user = userEvent.setup();
    render(
      <RunHost
        storage={storage()}
        createScripted={fakeTransport}
        createLoopback={fakeTransport}
        createAcoustic={fakeTransport}
        mediaDevices={mediaDevices}
        isSecureContext
        createBus={createAudioBus}
        createSynth={() => synth}
      />,
    );
    expectMute(true);

    await user.click(screen.getByRole("button", { name: button }));
    await screen.findByRole("heading", { name: "Choose your role" });
    expectMute(false);

    await user.click(screen.getByRole("button", { name: /Booth/ }));
    await screen.findByRole("heading", { name: "What you know" });
    expectMute(false);

    await user.click(screen.getByRole("button", { name: "See the replay" }));
    await user.click(screen.getByRole("button", { name: "End the drill" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: /The drill (is over|was ended early)/ })).toBeVisible());
    expectMute(false);
  });
});
