// @vitest-environment jsdom
// The hard rule for the guided night: played along the guide through the UI, it ends with exactly
// one message that arrived while you were away, and the replay opens on it.
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";

describe("Document: the guided night opens on the loss", () => {
  it("names where you were when the one lost message arrived, and opens the replay at that minute", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Start" }));
    // Do what the guide says: read, answer the chat, go to 206, write down what you know.
    await user.keyboard("1");
    await user.keyboard("2");
    await user.keyboard("3");
    await user.keyboard("l");
    await user.keyboard("1");
    await user.keyboard("2");
    await user.keyboard("{Enter}");
    // One missed line on the night screen.
    expect(within(screen.getByRole("list", { name: "Missed" })).getAllByRole("listitem")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "See what you knew" }));

    expect(
      screen.getByText("At 11:24 pm you were at 206. This message reached the duty phone and was never read."),
    ).toBeInTheDocument();
    // The replay's cursor opens at the minute you were back, with the loss line drawn,
    // and the lost message is named by kind, source and time only.
    expect(screen.getAllByText("At 11:28 pm").length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("Message on the duty phone, 11:24 pm");
    expect(document.body.textContent).not.toContain("Sam's text");
    expect(screen.queryByText("End of the record")).not.toBeInTheDocument();
    expect(screen.getByText(/Two of three reached you\. You missed a message on the duty phone at 11:24 pm\./)).toBeInTheDocument();
    // Nobody read it, so its words appear nowhere.
    expect(document.body.textContent).not.toMatch(/locked out/i);
  });
});
