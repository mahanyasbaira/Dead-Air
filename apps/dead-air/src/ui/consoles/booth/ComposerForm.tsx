/**
 * Composer: free text up to 64 bytes (UTF-8). Shows "About N characters left"
 * as the player types (consoles 3.2); airtime is shown in the replay. Over the limit, send is disabled and a visible reason says
 * why; Enter does not send either.
 */
import { useState, type FormEvent } from "react";
import { buildPayload, charactersLeftText, composerBudget } from "./composer";

export const PLACEHOLDER = "e.g. Wind picking up at the stage";

export const EMPTY_REASON = "Type a message to send.";

export interface ComposerProps {
  /** Called with at most 64 payload bytes. */
  onSend: (payload: Uint8Array) => void;
}

export function Composer({ onSend }: ComposerProps) {
  const [text, setText] = useState("");
  const budget = composerBudget(text);
  const empty = text.length === 0;
  const blocked = budget.overLimit || empty;
  const reason = budget.overLimit ? "Shorten the message to send it." : empty ? EMPTY_REASON : "";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (blocked) return;
    onSend(buildPayload(text));
    setText("");
  }

  return (
    <form className="booth-composer" onSubmit={submit} aria-label="Composer">
      <label className="booth-label" htmlFor="booth-message">
        Message
      </label>
      <input
        id="booth-message"
        className="booth-input"
        type="text"
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-describedby="booth-budget booth-reason"
        aria-invalid={budget.overLimit}
        placeholder={PLACEHOLDER}
      />
      <p id="booth-budget" className="booth-meta booth-num">
        {charactersLeftText(text)}
      </p>
      <p id="booth-reason" className={"booth-meta" + (budget.overLimit ? " booth-loss" : "")}>
        {reason}
      </p>
      <button className="booth-send" type="submit" disabled={blocked}>
        Send
      </button>
    </form>
  );
}
