import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import type { Night } from "../nights";
import { filterNights, SEARCH_THRESHOLD, tagsOf } from "../model/picker";
import { playedLine } from "../model/storage";
import { formatClockSpan } from "../model/clock-format";
export interface PickerProps {
  nights: readonly Night[];
  onChoose: (night: Night) => void;
  /** Back to the start screen. Escape does the same. */
  onBack?: () => void;
  /** Missed count of the latest finished run, per night id. */
  played?: Readonly<Record<string, number>>;
  notice?: ReactNode;
}
/** A dense list of nights. Each row is one button: title, what it trains, its clock span, played state. */
export function Picker({ nights, onChoose, onBack, played = {}, notice }: PickerProps): ReactElement {
  const [query, setQuery] = useState("");
  const searchable = nights.length > SEARCH_THRESHOLD;
  const shown = searchable ? filterNights(nights, query) : nights;
  const active = query.trim().toLowerCase();
  useEffect(() => {
    if (onBack === undefined) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape" || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);
  return (
    <main className="picker">
      {onBack !== undefined && (
        <p>
          <button type="button" className="link" aria-keyshortcuts="Escape" onClick={onBack}>
            Back
          </button>
        </p>
      )}
      <h1>Choose a night</h1>
      {notice}
      {searchable ? (
        <div className="night-search">
          <label>
            Search nights
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div role="group" aria-label="Filter by tag" className="night-filters">
            {tagsOf(nights).map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={active === tag.toLowerCase()}
                onClick={() => setQuery(active === tag.toLowerCase() ? "" : tag)}
              >
                {tag}
              </button>
            ))}
          </div>
          <p role="status">{shown.length === 1 ? "1 night" : `${shown.length} nights`}</p>
        </div>
      ) : null}
      <ul className="night-list" aria-label="Nights">
        {shown.map((n, i) => {
          const missed = played[n.id];
          return (
            <li key={n.id}>
              <button type="button" autoFocus={!searchable && i === 0} onClick={() => onChoose(n)}>
                <span className="night-title">{n.scenario.title}</span>
                <span className="night-length">{formatClockSpan(n.script.startClock, n.script.startClock + n.script.endsAt)}</span>
                <span className="night-summary">{n.script.summary}</span>
                {missed !== undefined && <span className="night-played">{playedLine(missed)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
