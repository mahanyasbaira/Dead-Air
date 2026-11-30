// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Picker } from "./Picker";
import { nights } from "../nights";
import { formatClockSpan } from "../model/clock-format";

describe("Picker", () => {
  it("lists the four nights by title, what each trains and clock span, each a button, with no search field", () => {
    render(<Picker nights={nights} onChoose={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "Choose a night" })).toBeInTheDocument();
    const rows = within(screen.getByRole("list", { name: "Nights" })).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    nights.forEach((n, i) => {
      const button = within(rows[i] as HTMLElement).getByRole("button");
      expect(button).toHaveTextContent(n.scenario.title);
      expect(button).toHaveTextContent(n.script.summary);
      // No raw tag slug ("guest-rules") and no comma-joined tag list.
      expect(button.textContent).not.toMatch(/\b[a-z]+-[a-z]+\b/);
      if (n.script.tags.length > 1) expect(button).not.toHaveTextContent(n.script.tags.join(", "));
      expect(button).not.toHaveTextContent(/Played/);
      expect(button).toHaveTextContent(formatClockSpan(n.script.startClock, n.script.startClock + n.script.endsAt));
      // The start line is the only length in minutes (Req 1.4).
      expect(button).not.toHaveTextContent(/\bmin(utes)?\b/);
    });
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("choosing a night passes that night on, by click or keyboard", async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    render(<Picker nights={nights} onChoose={onChoose} />);
    await user.click(screen.getByRole("button", { name: new RegExp(nights[2]!.scenario.title) }));
    expect(onChoose).toHaveBeenLastCalledWith(nights[2]);
    await user.keyboard("{Enter}");
    expect(onChoose).toHaveBeenCalledTimes(2);
  });
  it("says what the latest run missed, only for nights played on this device", () => {
    render(<Picker nights={nights} played={{ [nights[0]!.id]: 1, [nights[2]!.id]: 0 }} onChoose={() => {}} />);
    const rows = within(screen.getByRole("list", { name: "Nights" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Played, 1 missed");
    expect(rows[1]).not.toHaveTextContent(/Played/);
    expect(rows[2]).toHaveTextContent("Played, nothing missed");
  });
  it("Back and Escape both return", async () => {
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(<Picker nights={nights} onChoose={() => {}} onBack={onBack} />);
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onBack).toHaveBeenCalledTimes(2);
  });
});
