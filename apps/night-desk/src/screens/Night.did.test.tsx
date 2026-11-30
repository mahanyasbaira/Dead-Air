// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";

async function start() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Start" }));
  return user;
}
const did = (): string[] =>
  within(screen.getByRole("list", { name: "You did" }))
    .getAllByRole("listitem")
    .map((li) => li.textContent ?? "");

describe("Night: You did, again, and the end of the shift", () => {
  it("adds a line with its start time for every action", async () => {
    const user = await start();
    expect(screen.queryByRole("list", { name: "You did" })).not.toBeInTheDocument();
    await user.keyboard("1");
    await user.keyboard("w");
    expect(did()).toEqual(["11:10 pm You told Priya you're on your way.", "11:15 pm You waited two minutes."]);
  });

  it("offers the staff call again after the first one, with the earlier call in You did", async () => {
    const user = await start();
    expect(screen.getByRole("button", { name: /phone ms alder, the staff member on call/i })).toBeInTheDocument();
    await user.keyboard("c");
    expect(screen.queryByRole("button", { name: /the staff member on call/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /phone ms alder again/i })).toBeInTheDocument();
    expect(did()[0]).toBe("11:10 pm You phoned Ms Alder. She said to log it and call again if it gets worse.");
    await user.keyboard("c");
    expect(did()).toHaveLength(2);
  });

  it("shows Go to 206 only at guide step 3, as ten minutes away", async () => {
    const user = await start();
    expect(screen.queryByRole("button", { name: /go to 206/i })).not.toBeInTheDocument();
    await user.keyboard("1");
    expect(screen.queryByRole("button", { name: /go to 206/i })).not.toBeInTheDocument();
    await user.keyboard("2");
    const go = screen.getByRole("button", { name: /go to 206/i });
    expect(go).toHaveTextContent("10 min, away");
    expect(screen.getByText("Go to 206 and ask them to turn the music down.")).toBeInTheDocument();
  });

  it("keeps a guide line on screen until the night ends, then shows the end line and one focused button", async () => {
    const user = await start();
    for (const key of ["1", "2", "3"]) {
      expect(screen.getByRole("heading", { level: 2, name: "What do you do?" }).parentElement?.querySelector("p")).not.toBeNull();
      await user.keyboard(key);
    }
    expect(screen.getByText(/write down what you know/i)).toBeInTheDocument();
    await user.keyboard("l");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { level: 2, name: "11:30 pm. Your shift is handed over." })).toBeInTheDocument();
    const see = screen.getByRole("button", { name: "See what you knew" });
    expect(see).toHaveFocus();
    expect(screen.queryByRole("button", { name: /wait|phone ms alder|write a log entry/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/write down what you know/i)).not.toBeInTheDocument();
    // The missed text shows its time and source, never its words.
    expect(screen.getByText("A message went unseen")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/locked out/i);
  });
});
