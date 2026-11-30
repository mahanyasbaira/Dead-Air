// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";

/**
 * Exercises the actual rendered UI through the full journey:
 * intro -> start -> role switch -> advance past the delayed delivery ->
 * record both decisions -> debrief shows created/delivered/decided timing ->
 * reset returns to intro.
 */
describe("Dead Air demo journey (rendered UI)", () => {
  it("plays through role switch, delayed message, decisions, and debrief", async () => {
    const user = userEvent.setup();
    render(<App />);

    // The one drill notice is present up front.
    expect(screen.getAllByText(/Fiction\. Practice drill\./).length).toBeGreaterThan(0);

    // Intro -> start.
    await user.click(screen.getByRole("button", { name: /start the exercise/i }));

    // Default role is Booth; the field-only gust note is NOT visible to dispatch
    // at minute 0.
    expect(screen.queryByText(/a gust at the stage/i)).not.toBeInTheDocument();

    // Switch to Field Lead and advance to minute 1 to see the field-only event.
    await user.click(screen.getByRole("tab", { name: /view as tower/i }));
    await user.click(screen.getByRole("button", { name: /advance timeline/i }));
    expect(screen.getByText(/a gust at the stage/i)).toBeInTheDocument();

    // Timeline steps are [0,1,2,3,5,6]. We are now at minute 1.
    // The delayed wind note must NOT be visible to field before delivery (sim-min 5).
    // Advance to minute 2 (dispatch writes the note) — still before delivery.
    await user.click(screen.getByRole("button", { name: /advance timeline/i }));
    expect(screen.queryByText(/the wind note arrives/i)).not.toBeInTheDocument();

    // Record the field decision now (before the note arrives) at minute 2.
    await user.click(screen.getByLabelText(/keep going and watch the banners/i));
    expect(screen.getByText(/choice recorded at minute 2/i)).toBeInTheDocument();

    // Advance 2 -> 3 (crowd grows), still before delivery.
    await user.click(screen.getByRole("button", { name: /advance timeline/i }));
    expect(screen.queryByText(/the wind note arrives/i)).not.toBeInTheDocument();

    // Advance 3 -> 5: the delayed note arrives for field.
    await user.click(screen.getByRole("button", { name: /advance timeline/i }));
    expect(screen.getByText(/the wind note arrives/i)).toBeInTheDocument();

    // Switch to Dispatch and record its decision.
    await user.click(screen.getByRole("tab", { name: /view as booth/i }));
    await user.click(screen.getByLabelText(/suggest holding the acoustic set/i));

    // Advance to the end, then go to the debrief.
    await user.click(screen.getByRole("button", { name: /advance timeline/i }));
    await user.click(screen.getByRole("button", { name: /go to debrief/i }));

    // Debrief shows the dead-air gap (created 2, delivered 5, gap 3).
    const debriefHeading = screen.getByRole("heading", { name: /who knew what, when/i });
    expect(debriefHeading).toBeInTheDocument();
    expect(screen.getByText(/3 minutes of dead air/i)).toBeInTheDocument();

    // Both decisions appear with their recorded sim-times.
    expect(screen.getByText(/keep going and watch the banners/i)).toBeInTheDocument();
    expect(screen.getByText(/suggest holding the acoustic set/i)).toBeInTheDocument();

    // Reset returns to the intro screen.
    await user.click(screen.getByRole("button", { name: /reset demo/i }));
    expect(screen.getByRole("button", { name: /start the exercise/i })).toBeInTheDocument();
  });

  it("keeps role-specific info out of the other role's view", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /start the exercise/i }));

    // Advance to minute 2 as Dispatch: the created wind note is visible to dispatch.
    await user.click(screen.getByRole("button", { name: /advance timeline/i })); // ->1
    await user.click(screen.getByRole("button", { name: /advance timeline/i })); // ->2
    const dispatchPanel = screen.getByRole("tabpanel");
    expect(within(dispatchPanel).getByText(/you write a wind note/i)).toBeInTheDocument();

    // Field should not see that created note at minute 2.
    await user.click(screen.getByRole("tab", { name: /view as tower/i }));
    const fieldPanel = screen.getByRole("tabpanel");
    expect(
      within(fieldPanel).queryByText(/you write a wind note/i),
    ).not.toBeInTheDocument();
  });
});
