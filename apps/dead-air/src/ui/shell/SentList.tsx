/**
 * SentList (consoles 4.6): what you put on the line, in your own words, and
 * what became of it. Hairline rows; the loss colour only for a lost message.
 * Renders nothing until the first send.
 */
import { formatSimTime } from "./DecisionPrompt";
import { SENT_LABEL, isLostState, type SentItem } from "./sent";

export interface SentListProps {
  items: readonly SentItem[];
}

export function SentList({ items }: SentListProps) {
  if (items.length === 0) return null;
  return (
    <section className="run-sent" aria-labelledby="run-sent-title">
      <h2 id="run-sent-title" className="run-h">Sent</h2>
      <ol className="run-list">
        {items.map((item) => (
          <li key={item.id} className="run-row run-sent-row">
            <span className="run-time">{formatSimTime(item.sendTime)}</span>
            <span className="run-sent-text">{item.text}</span>
            <span className={isLostState(item.state) ? "run-sent-state run-loss" : "run-sent-state"}>
              {SENT_LABEL[item.state]}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
