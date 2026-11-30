import type { ReactElement, ReactNode } from "react";
import { nights } from "../nights";

/** The player of the guided night, which Start opens first. */
const player = nights.find((n) => n.script.guided === true)?.scenario.roles.find((r) => r.id === "ra")?.name;

export const START_LINE = "Ten minutes. Texts, knocks and calls arrive while you're busy. Afterwards, see what you missed.";
export function Start({ onStart, notice }: { onStart: () => void; notice?: ReactNode }): ReactElement {
  return (
    <main className="start">
      <h1>Night Desk</h1>
      <p className="lead">A rehearsal of a duty night, for new resident assistants before their first one.</p>
      <p>{START_LINE}</p>
      {player !== undefined && <p>You are {player}, on duty tonight.</p>}
      <p className="note">This is practice with invented scenarios. It does not replace your own organisation&rsquo;s training.</p>
      {notice}
      <div className="actions">
        <button type="button" autoFocus onClick={onStart}>
          Start
        </button>
      </div>
    </main>
  );
}
