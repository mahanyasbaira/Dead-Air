// @vitest-environment jsdom
/** Level strip (consoles 3.7): name, one line, static under reduced motion. */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { LevelReading } from "../../../transport/types";
import { LevelStrip } from "./LevelStrip";
afterEach(cleanup);
const m = (dbfs: number): LevelReading => ({ measured: true, dbfs });
const pointsOf = () => document.querySelector("polyline")?.getAttribute("points") ?? "";
describe("LevelStrip", () => {
  it("is one image named by the line state, drawing one polyline", () => {
    render(<LevelStrip readings={[m(-60), m(-20), m(0)]} label="Line: sending" visible reducedMotion={false} />);
    expect(screen.getByRole("img", { name: "Line: sending" })).toBeInTheDocument();
    expect(document.querySelectorAll("polyline")).toHaveLength(1);
    expect(document.querySelectorAll("svg *")).toHaveLength(1);
    expect(pointsOf()).toBe("0,16 160,5.3 320,0");
  });
  it("keeps its row but draws nothing while hidden", () => {
    render(<LevelStrip readings={[m(-10)]} label="Line: quiet" visible={false} reducedMotion={false} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(document.querySelector(".level-strip")).not.toBeNull();
  });
  it("redraws per reading normally, and only on a state change under reduced motion", () => {
    const { rerender } = render(<LevelStrip readings={[m(-60)]} label="Line: sending" visible reducedMotion />);
    const first = pointsOf();
    rerender(<LevelStrip readings={[m(-60), m(0)]} label="Line: sending" visible reducedMotion />);
    expect(pointsOf()).toBe(first);
    rerender(<LevelStrip readings={[m(-60), m(0)]} label="Line: receiving" visible reducedMotion />);
    expect(pointsOf()).toBe("0,16 320,0");
    rerender(<LevelStrip readings={[m(-60), m(0), m(-30)]} label="Line: receiving" visible reducedMotion={false} />);
    expect(pointsOf()).toBe("0,16 160,0 320,8");
  });
  it("under reduced motion draws the first window with a reading after a state change, then holds it", () => {
    // The console clears its window when the line goes quiet, so the window at the change is empty.
    const { rerender } = render(<LevelStrip readings={[]} label="Line: sending" visible reducedMotion />);
    expect(pointsOf()).toBe("");
    rerender(<LevelStrip readings={[m(-60), m(0)]} label="Line: sending" visible reducedMotion />);
    expect(pointsOf()).toBe("0,16 320,0");
    rerender(<LevelStrip readings={[m(-60), m(0), m(-30)]} label="Line: sending" visible reducedMotion />);
    expect(pointsOf()).toBe("0,16 320,0");
  });
  it("is hidden from assistive technology where the line state is printed beside it", () => {
    render(<LevelStrip readings={[m(-20)]} label="Line: sending" visible reducedMotion={false} named={false} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByLabelText("Line: sending")).toBeNull();
    expect(document.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(document.querySelectorAll("polyline")).toHaveLength(1);
  });
  it("draws a simulated carrier as a flat line, never a level", () => {
    render(
      <LevelStrip
        readings={[{ measured: false, carrier: true }, { measured: false, carrier: true }]}
        label="Line: sending"
        visible
        reducedMotion={false}
      />,
    );
    expect(pointsOf()).toBe("0,8 320,8");
  });
  it("holds a single reading across the strip", () => {
    render(<LevelStrip readings={[{ measured: false, carrier: true }]} label="Line: sending" visible reducedMotion={false} />);
    expect(pointsOf()).toBe("0,8 320,8");
  });
});
