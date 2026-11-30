// Channel habits as a plain table: one row per participant, in the order given.
// Counts only. No total row, no ordering, no colour. Every figure carries its unit.
// A figure the log cannot hold is an em dash, with the reason as hidden text:
// "Not known here" (arrivals-only participant) or "Not recorded" (anything else missing).
import { createContext, useContext } from "react";
import type { ReactElement } from "react";
import { HABIT_WHY } from "../ledger/habits";
import type { HabitColumn, Habits } from "../ledger/habits";
import { characters, duration } from "./habits-text";
import type { HistoryKnowledge } from "./types";

export interface HabitsTableProps {
  habits: readonly Habits[];
  /** Row labels and history, in the order the rows are shown. */
  participants: readonly { id: string; label: string; history: HistoryKnowledge }[];
}

/** The unit word of the record's time axis, set by the replay view. Internal; not exported from the entry. */
export const TimeUnitContext = createContext<string | null>(null);

const COLUMNS: readonly { key: HabitColumn; heading: string }[] = [
  { key: "transmissions", heading: "Messages sent" },
  { key: "meanBytes", heading: "Mean length" },
  { key: "meanAirtime", heading: "Mean time on the line" },
  { key: "collisionsInvolved", heading: "Collisions" },
  { key: "collisionsCaused", heading: "Collisions begun second" },
  { key: "readBack", heading: "Read back" },
];

function cell(h: Habits, key: HabitColumn, unit: string | null): string | null {
  switch (key) {
    case "meanBytes":
      return h.meanBytes === null ? null : characters(h.meanBytes);
    case "meanAirtime":
      return h.meanAirtime === null ? null : duration(h.meanAirtime, unit);
    case "readBack":
      return h.readBack === null ? null : `${h.readBack.read} of ${h.readBack.received}`;
    default: {
      const v = h[key];
      return v === null ? null : String(v);
    }
  }
}

export function HabitsTable({ habits, participants }: HabitsTableProps): ReactElement {
  const unit = useContext(TimeUnitContext);
  const byId = new Map(habits.map((h) => [h.participant, h]));
  return (
    <table className="hs-habits">
      <caption>Channel habits: plain counts from this record, one row per participant.</caption>
      <thead>
        <tr>
          <th scope="col">Participant</th>
          {COLUMNS.map((c) => (
            <th key={c.key} scope="col">
              <span>{c.heading}</span>
              <small className="hs-habit-why">{HABIT_WHY[c.key]}</small>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {participants.map((p) => {
          const h = byId.get(p.id);
          return (
            <tr key={p.id}>
              <th scope="row">{p.label}</th>
              {COLUMNS.map((c) => {
                const v = h === undefined ? null : cell(h, c.key, unit);
                if (v !== null) return <td key={c.key}>{v}</td>;
                const why = p.history === "arrivals-only" ? "Not known here" : "Not recorded";
                return (
                  <td key={c.key}>
                    <span aria-hidden="true">{"\u2014"}</span>
                    <span className="hs-sr">{why}</span>
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
