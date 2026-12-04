// The replay view: draws the worldline layout as one SVG, with the key and the
// knowledge limit under it and the same facts as plain sentences below.
// SVG only. All text is real <text>, so it stays selectable and prints.
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";
import type { Scenario } from "../engine/types";
import { gainAt } from "../ledger/clear-line";
import { computeHabits } from "../ledger/habits";
import type { HabitOptions } from "../ledger/habits";
import { HabitsTable, TimeUnitContext } from "./HabitsTable";
import { axisFrame, TEXT_X, TICK_X0, TICK_X1 } from "./frame";
import { habitSentences } from "./habits-text";
import { LABEL_LINE, labelBox, wrapLabel } from "./labels";
import type { Ledger } from "../ledger/ledger";
import { layoutWorldlines } from "./worldlines";
import { momentSentences } from "./moment";
import { summarise } from "./summary";
import { timelineText } from "./timeline";
import type { LegendKey, ReplayParticipant, Tone, Worldline } from "./types";
export interface ReplayViewProps {
  ledger: Ledger;
  scenario: Scenario;
  /** Who is on the page and what the log holds for each. Default: the scenario roles. */
  participants?: readonly ReplayParticipant[];
  /** Optional id -> readable name for facts and messages. */
  names?: Readonly<Record<string, string>>;
  /** Formats a sim-time for labels and sentences. Default: `String`. */
  formatTime?: (t: number) => string;
  /** Cursor in sim-time. null or absent shows the closed record. */
  at?: number | null;
  /** Optional sections. Each defaults to on. */
  sections?: { counterfactual?: boolean; prompts?: boolean; summary?: boolean; habits?: boolean };
  /** Passed to the habits computation. Only used when `sections.habits` is on. */
  habitOptions?: HabitOptions;
  /** A ready-made link to this replay. The kit never builds it. A "Copy link" button shows only when given. */
  shareUrl?: string;
}

/** Copies text with the clipboard when there is one; calls `setFallback(true)` when it cannot. */
function copyText(text: string, setFallback: (v: boolean) => void, onCopied?: () => void): void {
  const clip = typeof navigator === "undefined" ? undefined : navigator.clipboard;
  if (clip === undefined || typeof clip.writeText !== "function") return setFallback(true);
  clip.writeText(text).then(
    () => {
      setFallback(false);
      onCopied?.();
    },
    () => setFallback(true),
  );
}
const SANS = 'var(--sans, "IBM Plex Sans", system-ui, sans-serif)';
const MONO = 'var(--mono, "IBM Plex Mono", ui-monospace, monospace)';
const DOTS = "2 3";
const FONT_SIZE = 13;
/**
 * Colours are custom properties with the light values as fallbacks, so an app's
 * dark appearance applies without the kit knowing about it. Opacity is the only
 * thing that changes over time. The print block pins the light values on the
 * view (paper is white and the app's dark tokens would print pale text), draws
 * loss in ink, dotted, and keeps the figure on one page.
 */
const STYLE = `
.hs-replay { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); column-gap: 24px; row-gap: 16px; }
.hs-main { grid-column: 1 / -1; min-width: 0; }
.hs-controls { grid-column: 1 / -1; max-width: 62ch; }
.hs-side { font-size: 15px; line-height: 24px; }
.hs-side p { margin: 0 0 8px; max-width: 62ch; }
.hs-wide { grid-column: 1 / -1; }
.hs-frame { overflow-x: auto; overflow-y: hidden; }
.hs-scrub { margin-top: 8px; font-size: 15px; line-height: 24px; }
.hs-scrub label { display: block; color: var(--grey-1, #6B6861); font-size: 13px; line-height: 24px; }
.hs-scrub .hs-hint { margin: 0; font-family: inherit; font-size: 15px; color: var(--ink, #1A1916); }
.hs-scrub input { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 44px; margin: 0; background: transparent; cursor: pointer; }
.hs-scrub input::-webkit-slider-runnable-track { height: 2px; background: var(--ink, #1A1916); border: 0; }
.hs-scrub input::-moz-range-track { height: 2px; background: var(--ink, #1A1916); border: 0; }
.hs-scrub input::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 12px; height: 12px; margin-top: -5px; border: 0; border-radius: 2px; background: var(--ink, #1A1916); }
.hs-scrub input::-moz-range-thumb { width: 12px; height: 12px; border: 0; border-radius: 2px; background: var(--ink, #1A1916); }
.hs-scrub input:focus { outline: none; }
.hs-scrub input:focus-visible { outline: 2px solid var(--ink, #1A1916); outline-offset: 2px; }
.hs-scrub .hs-at { margin: 0 0 8px; font-family: ${MONO}; font-size: 13px; }
.hs-node-selected { fill: var(--paper, #F5F2EA); stroke: var(--ink, #1A1916); stroke-width: 2; }
.hs-decision { cursor: pointer; }
.hs-decision:focus { outline: none; }
.hs-hit { fill: transparent; stroke: none; }
.hs-decision:focus-visible .hs-hit { stroke: var(--ink, #1A1916); stroke-width: 2px; vector-effect: non-scaling-stroke; }
.hs-figure { margin: 0; }
.hs-swipe { display: none; margin: 0 0 8px; font-size: 13px; line-height: 20px; color: var(--grey-1, #6B6861); }
@media (max-width: 719px) { .hs-swipe { display: block; } }
.hs-figure svg { display: block; overflow: visible; }
.hs-frame > svg { width: 100%; max-width: var(--hs-w); min-width: calc(var(--hs-w) * 0.85); height: auto; }
@media (max-width: 719px) { .hs-frame > svg { width: var(--hs-w); min-width: var(--hs-w); } }
.hs-figure text { user-select: text; font-size: ${FONT_SIZE}px; }
.hs-ink { stroke: var(--ink, #1A1916); }
.hs-loss { stroke: var(--loss, #9A3B26); }
.hs-faded { stroke: var(--grey-3, #DDD9CF); }
.hs-ink, .hs-loss, .hs-faded { transition: opacity 120ms linear; }
.hs-side { transition: opacity 120ms linear; }
.hs-line-ink { stroke: var(--ink, #1A1916); }
.hs-line-grey { stroke: var(--grey-1, #6B6861); }
.hs-leader, .hs-axis { stroke: var(--grey-2, #A9A59B); stroke-width: 1; }
.hs-node { fill: var(--ink, #1A1916); }
.hs-fact { fill: var(--paper, #F5F2EA); stroke-width: 1.5; }
.hs-label { fill: var(--ink, #1A1916); font-family: ${SANS}; }
.hs-time { fill: var(--grey-1, #6B6861); font-family: ${MONO}; }
.hs-figure figcaption { max-width: 62ch; margin-top: 8px; font-size: 13px; line-height: 24px; color: var(--grey-1, #6B6861); }
.hs-figure figcaption p { margin: 0; }
.hs-legend { margin: 0; padding: 0; list-style: none; }
.hs-legend li { display: flex; gap: 8px; align-items: baseline; }
.hs-legend svg { flex: none; width: 24px; height: 16px; align-self: center; }
.hs-clear { margin-top: 8px; }
.hs-clear button, .hs-facilitate button { font: inherit; font-size: 15px; min-height: 44px; padding: 0 16px; color: var(--ink, #1A1916); background: var(--paper, #F5F2EA); border: 1px solid var(--ink, #1A1916); border-radius: 2px; cursor: pointer; }
.hs-clear button[aria-pressed="true"] { background: var(--ink, #1A1916); color: var(--paper, #F5F2EA); }
.hs-clear button:focus-visible { outline: 2px solid var(--ink, #1A1916); outline-offset: 2px; }
.hs-gains { margin: 8px 0 0; padding-left: 0; list-style: none; max-width: 62ch; font-size: 15px; line-height: 24px; }
.hs-gains li, .hs-gains p { margin: 0 0 8px; }
.hs-gains .hs-gain-head { display: block; font-family: ${MONO}; font-size: 13px; color: var(--grey-1, #6B6861); }
.hs-timeline { margin-top: 16px; }
.hs-timeline summary, .hs-habits-all summary { cursor: pointer; font-size: 15px; line-height: 24px; padding: 10px 0; }
.hs-timeline summary:focus-visible, .hs-habits-all summary:focus-visible { outline: 2px solid var(--ink, #1A1916); outline-offset: 2px; }
.hs-timeline ol { max-width: 62ch; margin: 8px 0 0; padding-left: 24px; font-size: 15px; line-height: 24px; }
.hs-facilitate h3 { margin: 0 0 8px; font-size: 15px; font-weight: 500; }
.hs-facilitate p, .hs-facilitate ul { max-width: 62ch; margin: 0 0 8px; font-size: 15px; line-height: 24px; }
.hs-facilitate ul { padding-left: 24px; }
.hs-facilitate button:focus-visible, .hs-facilitate textarea:focus-visible { outline: 2px solid var(--ink, #1A1916); outline-offset: 2px; }
.hs-facilitate textarea { display: block; box-sizing: border-box; width: 100%; max-width: 62ch; margin-top: 8px; font: inherit; font-size: 15px; line-height: 24px; color: var(--ink, #1A1916); background: var(--paper, #F5F2EA); border: 1px solid var(--grey-1, #6B6861); border-radius: 2px; }
.hs-habits-text p { max-width: 62ch; margin: 0 0 8px; font-size: 15px; line-height: 24px; }
.hs-habits-wrap { overflow-x: auto; }
.hs-habits { border-collapse: collapse; font-size: 15px; line-height: 24px; }
.hs-habits caption { text-align: left; max-width: 62ch; padding-bottom: 8px; }
.hs-habits th, .hs-habits td { text-align: left; vertical-align: top; padding: 4px 16px 4px 0; font-weight: 400; font-variant-numeric: tabular-nums; }
.hs-habits thead th { border-bottom: 1px solid var(--ink, #1A1916); }
.hs-habits .hs-habit-why { display: block; max-width: 24ch; font-size: 13px; line-height: 20px; }
.hs-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media print {
  .hs-replay { --paper: #F5F2EA; --ink: #1A1916; --grey-1: #6B6861; --grey-2: #A9A59B; --grey-3: #DDD9CF; --loss: #9A3B26; }
  .hs-facilitate button, .hs-facilitate textarea, .hs-scrub input { display: none; }
  .hs-frame { overflow: visible; }
  .hs-figure { break-inside: avoid; page-break-inside: avoid; }
  .hs-figure svg { max-height: 9in; }
  .hs-frame > svg { min-width: 0; width: 100%; }
  .hs-loss { stroke: var(--ink, #1A1916); stroke-dasharray: ${DOTS}; }
  .hs-faded { stroke: var(--grey-2, #A9A59B); }
}
@media (prefers-reduced-motion: reduce) {
  .hs-ink, .hs-loss, .hs-faded, .hs-side { transition: none; }
}
`;
const TONE_CLASS: Record<Tone, string> = { ink: "hs-ink", loss: "hs-loss", faded: "hs-faded" };
function lineClass(line: Worldline): string {
  return line.style.colour === "ink" ? "hs-line-ink" : "hs-line-grey";
}
export function ReplayView({ ledger, scenario, participants, names, formatTime, at: initialAt, sections, shareUrl, habitOptions }: ReplayViewProps): ReactElement {
  const [at, setAt] = useState<number | null>(initialAt ?? null);
  const [focus, setFocus] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [clearOn, setClearOn] = useState(false);
  const showCounterfactual = sections?.counterfactual !== false;
  const showPrompts = sections?.prompts !== false;
  const showSummary = sections?.summary !== false;
  const showHabits = sections?.habits === true;
  const [fallback, setFallback] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  const [linkFallback, setLinkFallback] = useState(false);
  const linkFieldRef = useRef<HTMLTextAreaElement | null>(null);
  const nodeRefs = useRef(new Map<string, SVGGElement>());
  const input = useMemo(
    () => ({
      ledger,
      scenario,
      ...(participants === undefined ? {} : { participants }),
      ...(names === undefined ? {} : { names }),
    }),
    [ledger, scenario, participants, names],
  );
  const layout = useMemo(() => layoutWorldlines(input, { at, focus, clearLine: showCounterfactual && clearOn }),
    [input, at, focus, showCounterfactual, clearOn],);
  const format = formatTime ?? String;
  const entries = useMemo(() => timelineText(layout, names, format), [layout, names, format]);
  const ordered = useMemo(() => [...layout.decisions].sort((a, b) => a.simTime - b.simTime), [layout.decisions]);
  const closed = useMemo(() => layoutWorldlines(input), [input]);
  // A clear line only means something when the record holds a message that took time or did not arrive.
  const clearChanges = useMemo(
    () => closed.signals.some((s) => s.fate !== "received" || s.arrivedAt !== s.sentAt),
    [closed.signals],
  );
  const canClear = showCounterfactual && clearChanges;
  const gains = useMemo(() => {
    if (!canClear || !clearOn) return null;
    const labelOf = new Map(layout.lines.map((l) => [l.id, l.label]));
    return ordered.flatMap((d) => {
      const ids = gainAt(ledger, d.actor, d.simTime);
      if (ids.length === 0) return [];
      const who = labelOf.get(d.actor) ?? d.actor;
      const text = `With a clear line, ${who} would also have had: ${ids.map((id) => names?.[id] ?? id).join(", ")}.`;
      return [{ id: d.id, head: `${format(d.simTime)}, ${d.label}`, text }];
    });
  }, [canClear, clearOn, layout.lines, ordered, ledger, names, format]);
  const habitRows = useMemo(() => {
    if (!showHabits) return [];
    const rows = layout.lines.map((l) => ({ id: l.id, label: l.label, history: l.history }));
    const decisions = layout.decisions.map((d) => ({ actor: d.actor, simTime: d.simTime }));
    return computeHabits(ledger, decisions, rows, habitOptions);
  }, [showHabits, layout.lines, layout.decisions, ledger, habitOptions]);
  const summary = useMemo(() => (showSummary ? summarise(input, format) : ""), [showSummary, input, format]);
  const prompts = showPrompts ? scenario.discussionPrompts.slice(0, 3) : [];
  const frame = useMemo(() => axisFrame(layout, format), [layout, format]);
  const timelineRef = useRef<HTMLDetailsElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // On a phone the diagram scrolls sideways, so the text timeline opens by default.
    const mq = typeof window === "undefined" || typeof window.matchMedia !== "function" ? null : window.matchMedia("(max-width: 719px)");
    if (mq?.matches === true && timelineRef.current !== null) timelineRef.current.open = true;
    // On a phone, start the chart at the first role's lane: the senders, and any line that never arrived, sit to its right.
    const box = frameRef.current;
    const first = layout.lines.find((l) => l.kind === "role");
    if (mq?.matches === true && box !== null && first !== undefined && box.scrollWidth > box.clientWidth) {
      box.scrollLeft = Math.max(0, first.x - frame.minX - 72);
    }
    // Only on first paint; later scrolling is the reader's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (fallback) fieldRef.current?.select();
  }, [fallback]);
  useEffect(() => {
    if (linkFallback) linkFieldRef.current?.select();
  }, [linkFallback]);
  const [copied, setCopied] = useState<"summary" | "link" | null>(null);
  useEffect(() => {
    if (copied === null) return;
    const t = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const copySummary = (): void => copyText(summary, setFallback, () => setCopied("summary"));
  const copyLink = (): void => {
    if (shareUrl !== undefined) copyText(shareUrl, setLinkFallback, () => setCopied("link"));
  };
  const sentences = useMemo(() => {
    if (at === null) return [];
    const who = layout.lines.filter((l) => l.kind === "role" && (focus === null || l.id === focus));
    return who.flatMap((l) => momentSentences(input, l.id, at, format));
  }, [input, layout.lines, at, focus, format]);
  if (layout.lines.length === 0) {
    return (
      <figure className="hs-figure">
        <p>Nothing was recorded.</p>
      </figure>
    );
  }
  const { time } = layout;
  const roles = layout.lines.filter((l) => l.kind === "role");
  const clear = (): void => {
    setAt(null);
    setFocus(null);
    setSelectedId(null);
  };
  const toggle = (id: string, actor: string, simTime: number): void => {
    if (selectedId === id) return clear();
    setSelectedId(id);
    setAt(simTime);
    setFocus(actor);
  };
  const onNodeKey = (e: KeyboardEvent<SVGGElement>, id: string, actor: string, simTime: number): void => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle(id, actor, simTime);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const i = ordered.findIndex((d) => d.id === id);
      const next = ordered[Math.max(0, Math.min(ordered.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next !== undefined) nodeRefs.current.get(next.id)?.focus();
    }
  };
  const scrubText = at === null ? "End of the record" : `At ${format(at)}`;
  return (
    <TimeUnitContext.Provider value={frame.unit}>
    <div
      className="hs-replay"
      onKeyDown={(e) => {
        if (e.key === "Escape" && (at !== null || selectedId !== null)) clear();
      }}
    >
      <style>{STYLE}</style>
      <div className="hs-main">
    <figure className="hs-figure">
      <p className="hs-swipe">Swipe the chart sideways to see every sender.</p>
      <div className="hs-frame" ref={frameRef}>
      <svg
        role="group"
        aria-label={`Replay: ${scenario.title}`}
        viewBox={`${frame.minX} 0 ${frame.width} ${frame.height}`}
        style={{ ["--hs-w" as string]: `${frame.width}px` }}
      >
        <g aria-hidden="true">
          {frame.title === null ? null : (
            <text className="hs-time" x={TEXT_X} y={time.top - 24} textAnchor="end">
              {frame.title}
            </text>
          )}
          {frame.ticks.map((k) => (
            <g key={`t:${k.t}`}>
              <line className="hs-axis" x1={TICK_X0} x2={TICK_X1} y1={k.y} y2={k.y} />
              <text className="hs-time" x={TEXT_X} y={k.y + 4} textAnchor="end">
                {k.text}
              </text>
            </g>
          ))}
        </g>
        <g aria-hidden="true">
          {layout.signals.map((s) => (
            <line
              key={`s:${s.id}`}
              className={TONE_CLASS[s.tone]}
              data-fate={s.fate}
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
              strokeWidth={1.5}
              {...(s.dotted ? { strokeDasharray: DOTS } : {})}
            />
          ))}
          {layout.arrivals.map((a) => (
            <line
              key={`a:${a.id}`}
              className={TONE_CLASS[a.tone]}
              data-outcome={a.outcome}
              x1={a.x}
              y1={a.y}
              x2={a.x + a.dx}
              y2={a.y}
              strokeWidth={1.5}
              {...(a.dotted ? { strokeDasharray: DOTS } : {})}
            />
          ))}
        </g>
        {layout.lines.map((line) => (
          <g
            key={line.id}
            role="group"
            data-participant={line.id}
            aria-label={`${line.label}: ${line.marks} marks`}
          >
            <text
              className="hs-label"
              x={line.x}
              y={line.yTop - 24}
              textAnchor="middle"
              fontWeight={line.style.labelWeight}
            >
              {line.label}
            </text>
            <line
              className={lineClass(line)}
              x1={line.x}
              x2={line.x}
              y1={line.yTop}
              y2={line.yBottom}
              strokeWidth={line.style.strokeWidth}
              {...(line.style.dash === "" ? {} : { strokeDasharray: line.style.dash })}
            />
            {layout.knowledge
              .filter((k) => k.participant === line.id)
              .map((k) => (
                <circle
                  key={`k:${k.id}`}
                  className={`hs-fact ${TONE_CLASS[k.tone]}`}
                  cx={k.x}
                  cy={k.y}
                  r={4}
                >
                  <title>{k.label}</title>
                </circle>
              ))}
            {layout.decisions
              .filter((d) => d.actor === line.id)
              .map((d) => {
                const rows = wrapLabel(d.label);
                const box = labelBox(d.label, d.labelX, d.labelY, d.side);
                const hit = {
                  x0: Math.min(box.x0, d.x - 4) - 4,
                  x1: Math.max(box.x1, d.x + 4) + 4,
                  y0: Math.min(box.y0, d.y - 6) - 4,
                  y1: Math.max(box.y1, d.y + 6) + 4,
                };
                const edge = d.side === "right" ? d.labelX - 4 : d.labelX + 4;
                const moved = Math.abs(d.labelY - d.y) > 2 || Math.abs(edge - d.x) > 20;
                return (
                <g
                  key={`d:${d.id}`}
                  className="hs-decision"
                  data-decision={d.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectedId === d.id}
                  aria-label={`${d.label}, ${format(d.simTime)}`}
                  ref={(el) => {
                    if (el === null) nodeRefs.current.delete(d.id);
                    else nodeRefs.current.set(d.id, el);
                  }}
                  onClick={() => toggle(d.id, d.actor, d.simTime)}
                  onKeyDown={(e) => onNodeKey(e, d.id, d.actor, d.simTime)}
                >
                  <rect className="hs-hit" x={hit.x0} y={hit.y0} width={hit.x1 - hit.x0} height={hit.y1 - hit.y0} />
                  {moved ? <line className="hs-leader" x1={d.x} y1={d.y} x2={edge} y2={d.labelY} /> : null}
                  <rect className={selectedId === d.id ? "hs-node hs-node-selected" : "hs-node"} x={d.x - 4} y={d.y - 6} width={8} height={12} />
                  <text
                    className="hs-label"
                    x={d.labelX}
                    y={d.labelY + 4}
                    textAnchor={d.side === "right" ? "start" : "end"}
                  >
                    {rows.map((r, i) => (
                      <tspan key={i} x={d.labelX} dy={i === 0 ? 0 : LABEL_LINE}>
                        {r}
                      </tspan>
                    ))}
                  </text>
                </g>
                );
              })}
          </g>
        ))}
      </svg>
      </div>
      <figcaption>
        <ul className="hs-legend">
          {layout.legend.map((k) => (
            <li key={k.id}>
              <Swatch id={k.id} />
              <span>{k.text}</span>
            </li>
          ))}
          {roles.length > 1
            ? roles.map((l) => (
                <li key={`role:${l.id}`}>
                  <svg viewBox="0 0 24 16" aria-hidden="true">
                    <line
                      className={lineClass(l)}
                      x1={12}
                      x2={12}
                      y1={0}
                      y2={16}
                      strokeWidth={l.style.strokeWidth}
                      {...(l.style.dash === "" ? {} : { strokeDasharray: l.style.dash })}
                    />
                  </svg>
                  <span>{`${l.label}: ${describeLine(l)}.`}</span>
                </li>
              ))
            : null}
        </ul>
        {layout.limits.map((l) => (
          <p key={l.participants.join("\u0000")}>{l.text}</p>
        ))}
      </figcaption>
    </figure>
      </div>
      <div className="hs-controls">
      <div className="hs-scrub">
        <label htmlFor="hs-moment">Moment in the record</label>
        {at === null ? (
          <p className="hs-hint" id="hs-moment-hint">
            Select a decision, or move the slider, to see what had reached each person at that moment.
          </p>
        ) : null}
        <input
          id="hs-moment"
          type="range"
          min={time.start}
          max={time.end}
          step={1}
          value={at ?? time.end}
          aria-valuetext={scrubText}
          {...(at === null ? { "aria-describedby": "hs-moment-hint" } : {})}
          onChange={(e) => {
            const v = Number(e.target.value);
            setAt(v >= time.end ? null : v);
            setFocus(null);
            setSelectedId(null);
          }}
        />
        {at === null ? null : <p className="hs-at">{scrubText}</p>}
      </div>
      <div className="hs-side" aria-live="polite">
        {sentences.map((t, i) => (
          <p key={i}>{t}</p>
        ))}
      </div>
      {canClear ? (
        <div className="hs-clear">
          <button type="button" aria-pressed={clearOn} onClick={() => setClearOn((v) => !v)}>
            Show a clear line
          </button>
        </div>
      ) : null}
      {gains !== null && gains.length > 0 ? (
        <ul className="hs-gains" aria-label="With a clear line">
          {gains.map((g) => (
            <li key={g.id}>
              <span className="hs-gain-head">{g.head}</span>
              <span>{g.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {gains !== null && gains.length === 0 ? (
        <div className="hs-gains">
          <p>With a clear line, nothing more would have reached anyone before their choices.</p>
        </div>
      ) : null}
      </div>
      {prompts.length > 0 ? (
        <div className="hs-facilitate hs-wide">
          <h3>Discussion prompts</h3>
          <ul>
            {prompts.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {showSummary ? (
        <div className="hs-facilitate hs-wide">
          <h3>Summary</h3>
          <p>{summary}</p>
          <button type="button" onClick={copySummary} aria-live="polite">
            {copied === "summary" ? "Copied" : "Copy summary"}
          </button>
          {fallback ? (
            <textarea ref={fieldRef} readOnly rows={4} aria-label="Summary text" value={summary} onFocus={(e) => e.currentTarget.select()} />
          ) : null}
        </div>
      ) : null}
      {showHabits ? (
        <div className="hs-facilitate hs-wide">
          <h3>Channel habits</h3>
          <div className="hs-habits-text">
            {layout.lines.map((l) => (
              <p key={l.id}>
                {habitSentences(l.label, habitRows.find((h) => h.participant === l.id), l.history, frame.unit).join(" ")}
              </p>
            ))}
          </div>
          <details className="hs-habits-all">
            <summary>All figures</summary>
            <div className="hs-habits-wrap">
              <HabitsTable
                habits={habitRows}
                participants={layout.lines.map((l) => ({ id: l.id, label: l.label, history: l.history }))}
              />
            </div>
          </details>
        </div>
      ) : null}
      {shareUrl !== undefined ? (
        <div className="hs-facilitate hs-wide">
          <button type="button" onClick={copyLink} aria-live="polite">
            {copied === "link" ? "Link copied" : "Copy link"}
          </button>
          {linkFallback ? (
            <textarea ref={linkFieldRef} readOnly rows={3} aria-label="Link text" value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
          ) : null}
        </div>
      ) : null}
      <details className="hs-timeline hs-wide" ref={timelineRef}>
        <summary>Text timeline</summary>
        <ol>
          {entries.map((e, i) => (
            <li key={`${e.kind}:${e.id}:${i}`}>{e.text}</li>
          ))}
        </ol>
      </details>
    </div>
    </TimeUnitContext.Provider>
  );
}

/** "solid line", "dashed, heavier line". Built from the style; no hue is ever named. */
function describeLine(l: Worldline): string {
  const dash = l.style.dash === "" ? "solid" : l.style.dash.startsWith("2") ? "dotted" : "dashed";
  return l.style.strokeWidth > 2 ? `${dash}, heavier line` : `${dash} line`;
}

/** The legend swatch for one key, drawn with the diagram's own marks. */
function Swatch({ id }: { id: LegendKey["id"] }): ReactElement {
  return (
    <svg viewBox="0 0 24 16" aria-hidden="true">
      {id === "decision" ? <rect className="hs-node" x={8} y={2} width={8} height={12} /> : null}
      {id === "fact" ? <circle className="hs-fact hs-ink" cx={12} cy={8} r={4} /> : null}
      {id === "signal" ? <line className="hs-ink" x1={2} y1={2} x2={22} y2={14} strokeWidth={1.5} /> : null}
      {id === "lost" ? <line className="hs-loss" x1={2} y1={2} x2={14} y2={9} strokeWidth={1.5} strokeDasharray={DOTS} /> : null}
      {id === "arrival" ? (
        <>
          <line className="hs-line-ink" x1={16} y1={0} x2={16} y2={16} strokeWidth={1} />
          <line className="hs-ink" x1={4} y1={8} x2={16} y2={8} strokeWidth={1.5} />
        </>
      ) : null}
    </svg>
  );
}
