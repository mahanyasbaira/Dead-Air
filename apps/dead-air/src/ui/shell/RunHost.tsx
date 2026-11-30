/**
 * RunHost (consoles 11.2, Req 1.1 to 1.3 and 6.1): owns one run from Entry to the
 * replay.
 *
 * Flow: Entry, role choice, console (with DecisionPrompt), replay (RunEnd).
 *
 * Log and state. One reducer holds the append-only log and the engine state
 * derived from it (`applyEntry` is the kit reducer behind the decision lock).
 * Each transport outcome is appended unchanged with `appendWire`. The scripted
 * transport re-emits its whole batch on every `resolve()`, so in Solo an outcome
 * already in the log is not appended twice. Other modes append every outcome.
 *
 * Sim time is the scenario timeline, never a clock. A send is stamped with the
 * cursor, or by the end of this device's own previous send if that is later, so
 * two sends never collide with each other. The cursor moves only when an outcome arrives (see log.ts). A burst
 * heard by the microphone is stamped with the next beat. Solo, Two tabs and Two
 * devices therefore replay the same way for the same seed and choices.
 *
 * Transport ownership. Entry builds the transport inside a click handler and
 * hands it over; from then on RunHost owns it (`ownedRef`). The subscription is
 * an effect (subscribe on mount, unsubscribe on cleanup), so StrictMode's extra
 * mount cycle subscribes, unsubscribes and subscribes again: one live
 * subscription. The effect never closes the transport. Close happens in
 * `release()` (Run again, Back to the start) and on final unmount, where the
 * close waits one microtask and is dropped if the component mounted again, which
 * is what StrictMode's simulated unmount does.
 *
 * Sends. Every send, from either console, gets a stable id (`<role>-<n>`, n
 * counted from the sends already in the log, so a resumed run continues the
 * count) and is recorded as a `send` entry. A transport that returns a promise
 * (acoustic) is recorded when that resolves, because a send that rejected never
 * went out. In Solo the partner's scheduled sends are recorded when the role is
 * chosen. The ids ride on the frames, so outcomes come back carrying them.
 *
 * Link status. A transport may report that it ended or faulted. RunHost adds one
 * plain sentence to the status line and carries on: decisions and the replay
 * still work, and the mode is never switched for the player.
 *
 * Sound. One audio bus lives as long as this component, across "Run again", and
 * is closed on final unmount only, by the same deferred check as the transport.
 *
 * Carrier lamp. `transport.mode` is not reactive. After a send RunHost re-renders,
 * and again when the airtime has passed (an injected scheduler, or the promise an
 * acoustic send returns). At that point it also ends the transmit on a loopback
 * transport and resolves a scripted one.
 *
 * Saved runs. See `Saved` below. A saved run that cannot be used is kept as it
 * is. `clear()` is called only from explicit choices: "Discard the saved run",
 * and "Start over" / "Run again" on a run this page saved (consoles 1.6). While
 * an unreadable save exists, the fresh run is held in memory only. Ending a
 * drill sets `ENDED_KEY`, so a reload reopens the replay (consoles 1.7).
 *
 * Batch 5. "Next minute" appears after `NEXT_MINUTE_AFTER_MS` on the console
 * with no outcome (an `advance` log entry, the kit's jumpTo). "See the replay"
 * before the last beat asks "End the drill at minute N?" in place. "Hear it"
 * runs the injected `RunHearIt` on its own screen. The Sent list is derived
 * from the log by `sentItems`.
 *
 * Task 30. A level strip sits under the line state while this device sends or
 * a burst is being decoded (`ConsoleLevel` reads `onLevel`). By sound, the
 * Booth shows the open burst as it decodes (`onPartial`); the outcome replaces
 * it. Under reduced motion no partial is shown (consoles 3.6, 3.7). A local
 * send drops the open burst (half-duplex), so it clears the partial and says
 * "The line was busy when you sent."; the acoustic transport logs the collision
 * (consoles 3.4).
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { nextSimTime } from "hindsight";
import type { AudioBus, AudioBusOptions, Synth } from "../fx/audio";
import { createAudioBus, createWebAudioSynth } from "../fx/audio";
import { BoothConsole } from "../consoles/booth";
import { estimateAirtimeSeconds } from "../consoles/booth/composer";
import { TowerConsole } from "../consoles/tower";
import { staticOnChannel9 } from "../../scenarios/static-on-channel-9";
import type { ReceiveMetadata } from "../../transport/acoustic-metadata";
import { NOMINAL_AIRTIME } from "../../transport/scripted";
import type { MediaDevicesLike } from "../../transport/select";
import { ConsoleFrame } from "./ConsoleFrame";
import { DecisionPrompt, formatSimTime } from "./DecisionPrompt";
import { Entry, type EntryStart } from "./Entry";
import { HearIt } from "./HearIt";
import { ConsoleLevel } from "./ConsoleLevel";
import { usePrefersReducedMotion } from "../fx/motion/reduced";
import type { PartialDecode } from "../../transport/types";
import { SentList } from "./SentList";
import { sentItems } from "./sent";
import type { RunHearIt } from "../../transport/hear-it-types";
import { RoleChoice } from "./RoleChoice";
import { RunEnd } from "./RunEnd";
import {
  DISCARDED_LINE,
  ENDED_KEY,
  HELD_LINE,
  NEXT_MINUTE_AFTER_MS,
  RESUMED_LINE,
  TIME_LINE,
  ROLE_KEY,
  UNSAVED_LINE,
  briefingFor,
  consoleFor,
  hasWire,
  isFinished,
  lastStep,
  partnerOf,
  partnerSchedule,
  scheduledSends,
  statusSentence,
  unreadableSentence,
  wireFor,
} from "./RunHost.model";
import {
  createDefaultAcoustic,
  createDefaultLoopback,
  createDefaultHearIt,
  createDefaultScripted,
  defaultLink,
  type LinkSettings,
} from "./factories";
import { appendAdvance, appendSend, appendWire, applyEntry, deriveState, type ConsoleLog } from "./log";
import { clear, load, save, type RestoreResult } from "./persist";
import type { StatusMessage } from "./StatusLine";
import type {
  ConsoleLogEntry,
  PersistedRun,
  PlayMode,
  RoleId,
  Scenario,
  SendRecord,
  SimState,
  Transport,
  TransportEvent,
  TransportFrame,
} from "./types";
import "./run.css";

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface RunHostProps {
  scenario?: Scenario;
  seed?: number;
  /** Defaults to `localStorage`. */
  storage?: StorageLike;
  createScripted?: (link: LinkSettings) => Transport;
  createLoopback?: (link: LinkSettings) => Transport;
  createAcoustic?: (link: LinkSettings) => Promise<Transport> | Transport;
  mediaDevices?: MediaDevicesLike | undefined;
  isSecureContext?: boolean;
  createBus?: (options: AudioBusOptions) => AudioBus;
  createSynth?: () => Synth;
  /** Runs `fn` after `ms` and returns a cancel function. Defaults to setTimeout. */
  schedule?: (fn: () => void, ms: number) => () => void;
  /** The "Hear it" runner, or undefined for none. Defaults to `createDefaultHearIt`. */
  createHearIt?: () => RunHearIt | undefined;
}

// ---- saved run -------------------------------------------------------------

/**
 * What was found in storage when RunHost mounted.
 * - none: nothing stored.
 * - valid: a usable run (resumes; acoustic waits at Entry for the microphone).
 * - unreadable: kept untouched, never overwritten; the fresh run is not saved.
 * - storage-error: storage is unavailable; the run continues in memory.
 */
type Saved =
  | { kind: "none" }
  | { kind: "valid"; run: PersistedRun; state: SimState; role: RoleId | null; ended: boolean }
  | { kind: "unreadable"; sentence: string }
  | { kind: "storage-error" };

function readSaved(storage: StorageLike | undefined, scenario: Scenario): Saved {
  if (!storage) return { kind: "storage-error" };
  const result: RestoreResult = load(storage);
  if (result.ok) {
    if (result.run.scenarioId !== scenario.id) {
      return { kind: "unreadable", sentence: unreadableSentence("unknown-scenario") };
    }
    let role: string | null = null;
    let ended = false;
    try {
      role = storage.getItem(ROLE_KEY);
      ended = storage.getItem(ENDED_KEY) === "1";
    } catch {
      role = null;
    }
    const known = scenario.roles.some((r) => r.id === role);
    return { kind: "valid", run: result.run, state: result.state, role: known ? role : null, ended: ended && known };
  }
  if (result.reason === "empty") return { kind: "none" };
  if (result.reason === "storage-error") return { kind: "storage-error" };
  return { kind: "unreadable", sentence: unreadableSentence(result.reason) };
}

function defaultStorage(): StorageLike | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

// ---- run state -------------------------------------------------------------

interface RunState {
  log: ConsoleLogEntry[];
  sim: SimState;
}
type RunAction =
  | { type: "wire"; event: TransportEvent; dedupe: boolean }
  | { type: "send"; sends: SendRecord[] }
  | { type: "decision"; log: ConsoleLogEntry[] }
  | { type: "advance"; simTime: number }
  | { type: "load"; log: ConsoleLogEntry[] }
  | { type: "reset" };

function runReducer(scenario: Scenario) {
  return (state: RunState, action: RunAction): RunState => {
    switch (action.type) {
      case "wire": {
        if (action.dedupe && hasWire(state.log, action.event)) return state;
        const log = appendWire(state.log, action.event);
        return { log, sim: applyEntry(state.sim, log[log.length - 1]) };
      }
      case "send": {
        const log = action.sends.reduce<ConsoleLogEntry[]>((l, send) => appendSend(l, send), state.log);
        return { log, sim: state.sim };
      }
      case "advance": {
        const log = appendAdvance(state.log, action.simTime);
        return { log, sim: applyEntry(state.sim, log[log.length - 1]) };
      }
      case "decision":
      case "load":
        return { log: action.log, sim: deriveState(scenario, action.log) };
      case "reset":
        return { log: [], sim: deriveState(scenario, []) };
    }
  };
}

type Persist = "on" | "held" | "memory";
type Phase = "entry" | "hear" | "role" | "run";

const STATUS_KEEP = 20;
const isThenable = (v: unknown): v is PromiseLike<unknown> =>
  typeof v === "object" && v !== null && typeof (v as { then?: unknown }).then === "function";

export function RunHost(props: RunHostProps) {
  const scenario = props.scenario ?? staticOnChannel9;
  const seed = props.seed ?? 9;
  const storage = useMemo(() => props.storage ?? defaultStorage(), [props.storage]);

  // Read once. Pure: it only reads storage.
  const [boot] = useState(() => {
    const saved = readSaved(storage, scenario);
    // An ended drill reopens its replay in any mode: no transport is needed (consoles 1.7).
    const ended = saved.kind === "valid" && saved.ended && saved.role !== null ? saved : null;
    const resume =
      !ended && saved.kind === "valid" && saved.run.mode !== "acoustic" && saved.role !== null ? saved : null;
    return { saved, resume, ended };
  });
  const { saved, resume, ended } = boot;
  const reopened = resume ?? ended;

  const reducer = useMemo(() => runReducer(scenario), [scenario]);
  const [run, dispatch] = useReducer(reducer, undefined, (): RunState =>
    reopened ? { log: reopened.run.log, sim: reopened.state } : { log: [], sim: deriveState(scenario, []) },
  );

  const [phase, setPhase] = useState<Phase>(reopened ? "run" : "entry");
  const [mode, setMode] = useState<PlayMode | null>(reopened ? reopened.run.mode : null);
  const [role, setRole] = useState<RoleId | null>(reopened ? reopened.role : null);
  const [transport, setTransport] = useState<Transport | null>(null);
  const [showEnd, setShowEnd] = useState(ended !== null);
  const [resumed, setResumed] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [idle, setIdle] = useState(false);
  const [hearRunner] = useState(() => (props.createHearIt ?? createDefaultHearIt)());
  const [entryKey, setEntryKey] = useState(0);
  const [muted, setMuted] = useState(false);
  const [partial, setPartial] = useState<PartialDecode | null>(null);
  const partialRef = useRef(partial);
  partialRef.current = partial;
  const reducedMotion = usePrefersReducedMotion();
  const [, setTick] = useState(0);
  const [statuses, setStatuses] = useState<StatusMessage[]>([]);
  const [persist, setPersist] = useState<Persist>(
    saved.kind === "unreadable" ? "held" : saved.kind === "storage-error" ? "memory" : "on",
  );
  const [discarded, setDiscarded] = useState(false);
  const [waitingForMic, setWaitingForMic] = useState(saved.kind === "valid" && saved.run.mode === "acoustic");

  // Refs read by callbacks that must not go stale.
  const aliveRef = useRef(false);
  const ownedRef = useRef<Transport | null>(null);
  const cancelsRef = useRef(new Set<() => void>());
  const keyRef = useRef(0);
  const cursorRef = useRef(run.sim.cursorSimTime);
  cursorRef.current = run.sim.cursorSimTime;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const roleRef = useRef(role);
  roleRef.current = role;
  const pendingRef = useRef<Saved>(saved.kind === "valid" && saved.run.mode === "acoustic" ? saved : { kind: "none" });
  const linkRef = useRef<LinkSettings | null>(null);
  if (!linkRef.current) {
    linkRef.current = defaultLink();
    linkRef.current.seed = reopened ? reopened.run.seed : seed;
  }
  const logRef = useRef(run.log);
  logRef.current = run.log;
  /** Own sends made so far by this role in this run, or null until counted from the log. */
  const sendCountRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const resumedNoted = useRef(false);
  /** Sim-time until which this device's own last send still occupies the line. */
  const busyUntilRef = useRef(0);
  /** A send is stamped with the cursor, or later if the line is still busy with our last send. */
  const sendClock = useCallback(() => Math.max(cursorRef.current, busyUntilRef.current), []);

  const addStatus = useCallback((text: string, loss?: boolean) => {
    if (!aliveRef.current) return;
    setStatuses((s) => [...s, { key: keyRef.current++, text, ...(loss ? { loss: true } : {}) }].slice(-STATUS_KEEP));
  }, []);

  const busRef = useRef<AudioBus | null>(null);
  if (!busRef.current) {
    busRef.current = (props.createBus ?? createAudioBus)({
      onStatus: (text) => addStatus(text),
      createSynth: props.createSynth ?? createWebAudioSynth,
    });
  }
  const bus = busRef.current;
  const schedule = props.schedule ?? defaultSchedule;

  const bump = useCallback(() => setTick((t) => t + 1), []);
  /** The name on screen for a role id: "Booth", "Tower". */
  const roleName = useCallback((id: string): string => scenario.roles.find((r) => r.id === id)?.name ?? id, [scenario]);
  const confirmRef = useRef<HTMLParagraphElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);
  const askedRef = useRef(false);
  useEffect(() => {
    // Focus the question when it appears, and "See the replay" again after "Keep going".
    if (confirmEnd) confirmRef.current?.focus();
    else if (askedRef.current) replayRef.current?.focus();
    askedRef.current = confirmEnd;
  }, [confirmEnd]);

  const cancelAll = useCallback(() => {
    for (const cancel of cancelsRef.current) cancel();
    cancelsRef.current.clear();
  }, []);

  /** Close the owned transport once. */
  const release = useCallback(() => {
    cancelAll();
    const t = ownedRef.current;
    ownedRef.current = null;
    if (t) t.close();
  }, [cancelAll]);

  // Alive flag, mute sync, and the final-unmount close.
  useEffect(() => {
    aliveRef.current = true;
    bus.setMuted(mutedRef.current);
    return () => {
      aliveRef.current = false;
      cancelAll();
      bus.setMuted(true); // silences a carrier that is still on
      queueMicrotask(() => {
        if (!aliveRef.current) {
          release();
          bus.close();
        }
      });
    };
  }, [bus, cancelAll, release]);

  // Resume a saved Solo or Two tabs run: rebuild the transport with the same factory.
  useEffect(() => {
    if (!resume) return;
    const link = linkRef.current as LinkSettings;
    configureLink(link, scenario, resume.role as RoleId, resume.run.seed, cursorRef);
    const make = resume.run.mode === "loopback" ? props.createLoopback ?? createDefaultLoopback : props.createScripted ?? createDefaultScripted;
    const t = make(link);
    ownedRef.current = t;
    setTransport(t);
    if (!resumedNoted.current) {
      resumedNoted.current = true;
      setResumed(true);
    }
    return () => {
      if (ownedRef.current === t) ownedRef.current = null;
      t.close();
    };
    // Runs once per mount; the props are factories read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One subscription per transport. The effect never closes the transport.
  useEffect(() => {
    if (!transport) return;
    const offStatus = transport.onStatus?.((status) => {
      // A transport being closed by us (Run again, Back to the start) is not news.
      if (ownedRef.current !== transport) return;
      addStatus(statusSentence(modeRef.current, status), true);
    });
    const offPartial = (transport as Partial<{ onPartial(l: (p: PartialDecode) => void): () => void }>).onPartial?.(
      (p) => {
        if (aliveRef.current && ownedRef.current === transport && p.sender !== roleRef.current) setPartial(p);
      },
    );
    const off = transport.on((event) => {
      const r = roleRef.current;
      setPartial((p) => (p && p.sender === event.sender ? null : p));
      dispatch({ type: "wire", event, dedupe: modeRef.current === "solo" });
      if (r && event.kind === "received" && event.recipient === r && consoleFor(scenario, r) === "booth") {
        bus.play({ kind: "chirp", direction: "received" });
      }
      bump();
    });
    return () => {
      off();
      offStatus?.();
      offPartial?.();
      setPartial(null);
    };
  }, [transport, scenario, bus, bump, addStatus]);

  // Save on every append and decision, unless the stored run is being kept.
  useEffect(() => {
    if (phase !== "run" || persist !== "on" || !storage || !mode || !role) return;
    const result = save(storage, { version: 1, scenarioId: scenario.id, seed: linkRef.current?.seed ?? seed, mode, log: run.log });
    let ok = result.ok;
    if (ok) {
      try {
        storage.setItem(ROLE_KEY, role);
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      setPersist("memory");
      addStatus(UNSAVED_LINE, true);
    }
  }, [run.log, persist, phase, mode, role, storage, scenario.id, seed, addStatus]);

  // "Next minute" (consoles 4.8): offered after 10 s on the console with nothing
  // arriving. Any new outcome or move of the cursor starts the wait again.
  const wireCount = run.log.reduce((n, e) => (e.kind === "wire" ? n + 1 : n), 0);
  const onConsole = phase === "run" && !showEnd && role !== null && transport !== null;
  const drillOver = isFinished(run.sim);
  useEffect(() => {
    setIdle(false);
    if (!onConsole || drillOver) return;
    const cancel = schedule(() => {
      if (aliveRef.current) setIdle(true);
    }, NEXT_MINUTE_AFTER_MS);
    return cancel;
    // `schedule` is a prop; a new identity each render must not restart the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onConsole, drillOver, wireCount, run.sim.cursorSimTime]);

  // Keys on the console: N for "Next minute", Escape to keep going from the end question.
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === "Escape" && confirmEnd) {
      e.preventDefault();
      setConfirmEnd(false);
    } else if ((e.key === "n" || e.key === "N") && idle && onConsole) {
      e.preventDefault();
      nextMinute();
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- actions -------------------------------------------------------------

  function applyMuted(next: boolean) {
    setMuted(next);
    bus.setMuted(next);
  }

  function leave() {
    release();
    busyUntilRef.current = 0;
    sendCountRef.current = null;
    setTransport(null);
    setMode(null);
    setRole(null);
    setShowEnd(false);
    setResumed(false);
    setConfirmEnd(false);
    setIdle(false);
    dispatch({ type: "reset" });
    linkRef.current = { ...defaultLink(), seed };
    setPhase("entry");
    setEntryKey((k) => k + 1);
  }

  function onStart(start: EntryStart) {
    release();
    ownedRef.current = start.transport;
    setTransport(start.transport);
    setMode(start.mode);
    setShowEnd(false);
    busyUntilRef.current = 0;
    sendCountRef.current = null;
    if (start.reason) addStatus(start.reason, true);
    const pending = pendingRef.current;
    if (pending.kind === "valid" && pending.run.mode === start.mode) {
      // The two-device run that was waiting for the microphone continues.
      pendingRef.current = { kind: "none" };
      setWaitingForMic(false);
      dispatch({ type: "load", log: pending.run.log });
      if (pending.role) {
        configureLink(linkRef.current as LinkSettings, scenario, pending.role, pending.run.seed, cursorRef);
        setRole(pending.role);
        setPhase("run");
        setResumed(true);
        return;
      }
      (linkRef.current as LinkSettings).seed = pending.run.seed;
    } else {
      pendingRef.current = { kind: "none" };
      setWaitingForMic(false);
      dispatch({ type: "reset" });
    }
    setRole(null);
    setPhase("role");
  }

  function chooseRole(next: RoleId) {
    configureLink(linkRef.current as LinkSettings, scenario, next, linkRef.current?.seed ?? seed, cursorRef);
    setRole(next);
    setPhase("run");
    if (storage && persist === "on") {
      try {
        if (storage.getItem(ENDED_KEY) !== null) storage.removeItem(ENDED_KEY);
      } catch {
        /* nothing to do */
      }
    }
    if (modeRef.current === "solo") {
      // The partner's sends are known from its schedule, so they are logged now.
      dispatch({ type: "send", sends: scheduledSends(partnerSchedule(scenario, next)) });
    }
  }

  /** Forget the saved run and go back to the start (consoles 1.6). Also "Run again". */
  function startOver() {
    if (storage && persist === "on") {
      clear(storage);
      for (const key of [ROLE_KEY, ENDED_KEY]) {
        try {
          storage.removeItem(key);
        } catch {
          /* nothing to do */
        }
      }
    }
    leave();
  }

  /** Open the replay and remember that this drill has ended (consoles 1.7). */
  function endDrill() {
    setConfirmEnd(false);
    setShowEnd(true);
    if (storage && persist === "on") {
      try {
        storage.setItem(ENDED_KEY, "1");
      } catch {
        /* the replay still opens; a reload resumes the console instead */
      }
    }
  }

  /** "Next minute" (consoles 4.8): move to the next beat; in Solo, let the partner's line resolve. */
  function nextMinute() {
    if (isFinished(run.sim)) return;
    setIdle(false);
    dispatch({ type: "advance", simTime: nextSimTime(scenario, run.sim.cursorSimTime) });
    if (modeRef.current === "solo") {
      (ownedRef.current as Partial<{ resolve(): unknown }> | null)?.resolve?.();
    }
    bump();
  }

  function discardSaved() {
    clear(storage as StorageLike);
    setPersist("on");
    setDiscarded(true);
  }

  /** Every send, from either console, goes through here. */
  const sendFrame = useCallback(
    (plain: TransportFrame) => {
      const t = ownedRef.current;
      if (!t) return;
      if (sendCountRef.current === null) {
        sendCountRef.current = logRef.current.filter((e) => e.kind === "send" && e.send.sender === plain.sender).length;
      }
      const id = plain.id ?? `${plain.sender}-${sendCountRef.current++}`;
      const frame: TransportFrame = { ...plain, id };
      // Airtime is recorded only where the value is known: the frame's own, or in Solo
      // and Two tabs the nominal value the transport used for this frame. By sound the
      // measured length stays inside the transport, so it is left unrecorded.
      const airtime = frame.airtime ?? (modeRef.current === "acoustic" ? undefined : NOMINAL_AIRTIME);
      const record = () => {
        if (aliveRef.current && ownedRef.current === t) {
          dispatch({
            type: "send",
            sends: [
              {
                id,
                sender: frame.sender,
                recipient: frame.recipient,
                sendTime: frame.sendTime,
                bytes: frame.payload.length,
                ...(airtime === undefined ? {} : { airtime }),
                // The player's own words for the Sent list; the payload is cut at code points.
                text: textDecoder.decode(frame.payload),
              },
            ],
          });
        }
      };
      busyUntilRef.current = frame.sendTime + (frame.airtime ?? NOMINAL_AIRTIME);
      const fail = () => addStatus("The line failed while sending. Nothing was sent.", true);
      let result: unknown;
      try {
        result = t.send(frame);
      } catch {
        fail();
        return;
      }
      if (!isThenable(result)) record();
      bus.play({ kind: "carrier", state: "on" });
      bus.play({ kind: "chirp", direction: "sent" });
      // Sending turns capture off, so a burst still arriving is gone (consoles 3.4).
      if (partialRef.current) {
        partialRef.current = null;
        setPartial(null);
        addStatus(BUSY_LINE, true);
      }
      bump();
      let cancel: () => void = () => {};
      const done = () => {
        cancelsRef.current.delete(cancel);
        if (!aliveRef.current || ownedRef.current !== t) return;
        const x = t as Partial<{ endTransmit(): void; resolve(): unknown }>;
        x.endTransmit?.();
        x.resolve?.();
        bus.play({ kind: "carrier", state: "off" });
        bump();
      };
      if (isThenable(result)) {
        result.then(() => {
          record();
          done();
        }, () => {
          fail();
          done();
        });
      } else {
        cancel = schedule(done, Math.round(estimateAirtimeSeconds(frame.payload.length) * 1000));
        cancelsRef.current.add(cancel);
      }
    },
    [addStatus, bump, bus, schedule],
  );

  // A transport the consoles can read and send through. `send` is the one real send.
  const consoleLink = useMemo<Transport | null>(
    () =>
      transport && {
        send: sendFrame,
        on: (l) => transport.on(l),
        get mode() {
          return transport.mode;
        },
        close: () => transport.close(),
      },
    [transport, sendFrame],
  );

  // ---- render --------------------------------------------------------------

  const gesture = () => bus.gesture();
  const cursor = run.sim.cursorSimTime;
  const finished = isFinished(run.sim);

  const notice = (
    <>
      {persist === "held" && saved.kind === "unreadable" && (
        <section className="run-notice" aria-label="Saved run">
          <p>{saved.sentence}</p>
          <p>{HELD_LINE}</p>
          <button type="button" className="run-btn" onClick={discardSaved}>Discard the saved run</button>
        </section>
      )}
      {persist === "memory" && saved.kind === "storage-error" && (
        <section className="run-notice" aria-label="Saved run"><p>{UNSAVED_LINE}</p></section>
      )}
      {discarded && persist === "on" && (
        <section className="run-notice" aria-label="Saved run"><p>{DISCARDED_LINE}</p></section>
      )}
      {waitingForMic && phase === "entry" && (
        <section className="run-notice" aria-label="Saved run">
          <p>A saved run used two devices by sound. Choose Two devices to continue it. Any other choice starts a new run.</p>
        </section>
      )}
      {resumed && phase === "run" && (
        <section className="run-notice" aria-label="Saved run">
          <p>
            {RESUMED_LINE}{" "}
            <button type="button" className="run-btn run-quiet" onClick={startOver}>Start over</button>
          </p>
        </section>
      )}
    </>
  );

  const nameOf = roleName;
  const frameProps = {
    title: scenario.title,
    statusMessages: statuses,
    muted,
    onToggleMute: () => applyMuted(!muted),
  };

  let body: JSX.Element;
  if (phase === "entry") {
    const l = linkRef.current as LinkSettings;
    body = (
      <Entry
        key={entryKey}
        onStart={onStart}
        initialMuted={muted}
        onMutedChange={applyMuted}
        {...(hearRunner ? { onHearIt: () => setPhase("hear") } : {})}
        createScripted={() => (props.createScripted ?? createDefaultScripted)(l)}
        createLoopback={() => (props.createLoopback ?? createDefaultLoopback)(l)}
        createAcoustic={() => (props.createAcoustic ?? createDefaultAcoustic)(l)}
        {...("mediaDevices" in props ? { mediaDevices: props.mediaDevices } : {})}
        {...("isSecureContext" in props ? { isSecureContext: props.isSecureContext } : {})}
      />
    );
  } else if (phase === "hear" && hearRunner) {
    body = (
      <ConsoleFrame {...frameProps} title="Hear it" focusTitle>
        <HearIt
          run={hearRunner}
          isMuted={() => mutedRef.current}
          muted={muted}
          onSolo={() => {
            const l = linkRef.current as LinkSettings;
            onStart({ mode: "solo", transport: (props.createScripted ?? createDefaultScripted)(l) });
          }}
          onBack={leave}
        />
      </ConsoleFrame>
    );
  } else if (showEnd && role) {
    // Nothing plays on the replay, so the last sound line is not repeated above it.
    body = (
      <ConsoleFrame {...frameProps} statusMessages={[]}>
        <RunEnd
          scenario={scenario}
          log={run.log}
          state={run.sim}
          mode={mode as PlayMode}
          localRole={role}
          onRunAgain={startOver}
        />
      </ConsoleFrame>
    );
  } else if (phase === "role" || !role || !consoleLink) {
    body = (
      <ConsoleFrame {...frameProps}>
        <RoleChoice scenario={scenario} onChoose={chooseRole} />
        <p className="run-actions"><button type="button" className="run-btn" onClick={leave}>Back to the start</button></p>
      </ConsoleFrame>
    );
  } else {
    const partner = partnerOf(scenario, role);
    const events = wireFor(run.log, role);
    const meta = (events[events.length - 1] as { meta?: ReceiveMetadata } | undefined)?.meta;
    const busy = consoleLink.mode === "transmitting" ? "sending" : partial ? "receiving" : null;
    // The Booth prints the line state in words, so its strip is not named again (consoles 3.7).
    const strip = transport && (
      <ConsoleLevel transport={transport} busy={busy} reducedMotion={reducedMotion} named={consoleFor(scenario, role) !== "booth"} />
    );
    body = (
      <ConsoleFrame {...frameProps}>
        <section className="run-brief" aria-labelledby="run-brief-title">
          <h2 id="run-brief-title" className="run-h">What you know</h2>
          <ol className="run-list">
            {briefingFor(scenario, role, cursor).map((e) => (
              <li key={e.id} className="run-row">
                <span className="run-time">{formatSimTime(e.simTime)}</span> {e.title}. {e.body}
              </li>
            ))}
          </ol>
        </section>
        {consoleFor(scenario, role) === "booth" ? (
          <BoothConsole
            events={events}
            transport={consoleLink}
            mode={mode as PlayMode}
            self={role}
            partner={partner}
            now={sendClock}
            {...(meta ? { lastMeasurement: meta } : {})}
            nameOf={nameOf}
            strip={strip}
            partial={reducedMotion ? null : partial}
          />
        ) : (
          <TowerConsole
            events={events}
            onCue={(sound) => bus.play(sound)}
            nameOf={nameOf}
            strip={strip}
            onSend={(_text, payload) =>
              sendFrame({ sender: role, recipient: partner, payload, sendTime: sendClock() })
            }
          />
        )}
        <SentList items={sentItems(run.log, role, { onAir: transport?.mode === "transmitting", knowsOutcome: mode === "solo" })} />
        <DecisionPrompt scenario={scenario} role={role} log={run.log as ConsoleLog} onRecord={(log) => dispatch({ type: "decision", log })} />
        <p className="run-progress">
          <span className="run-time">Minute {cursor} of {lastStep(scenario)}.</span>{" "}
          {finished ? "The drill has reached its last beat." : TIME_LINE}
        </p>
        {idle && !finished && (
          <p className="run-actions">
            <button type="button" className="run-btn" aria-keyshortcuts="N" onClick={nextMinute}>
              Next minute
            </button>
            <span className="run-hint">Nothing has arrived for a while. N moves the drill on.</span>
          </p>
        )}
        {confirmEnd ? (
          <div className="run-confirm" role="group" aria-labelledby="run-confirm-q">
            <p id="run-confirm-q" ref={confirmRef} tabIndex={-1} className="run-h">
              End the drill at {formatSimTime(cursor)}?
            </p>
            <p className="run-actions">
              <button type="button" className="run-btn run-primary" onClick={endDrill}>End the drill</button>
              <button type="button" className="run-btn run-quiet" onClick={() => setConfirmEnd(false)}>Keep going</button>
            </p>
          </div>
        ) : (
          <p className="run-actions">
            <button ref={replayRef} type="button" className={finished ? "run-btn run-primary" : "run-btn"} onClick={() => (finished ? endDrill() : setConfirmEnd(true))}>
              See the replay
            </button>
            <button type="button" className="run-btn run-quiet" onClick={leave}>Back to the start</button>
          </p>
        )}
      </ConsoleFrame>
    );
  }

  return (
    <div className="run" onClickCapture={gesture} onKeyDownCapture={gesture}>
      {notice}
      {body}
    </div>
  );
}

const textDecoder = new TextDecoder();

/** The live line when this device sends over a message still arriving (consoles 3.4). */
export const BUSY_LINE = "The line was busy when you sent.";

function defaultSchedule(fn: () => void, ms: number): () => void {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
}

/** Fill in what the run decides after Entry has built the transport. */
function configureLink(
  link: LinkSettings,
  scenario: Scenario,
  role: RoleId,
  seed: number,
  cursor: { current: number },
): void {
  link.localId = role;
  link.remoteId = partnerOf(scenario, role);
  link.seed = seed;
  link.schedule = partnerSchedule(scenario, role);
  link.now = () => nextSimTime(scenario, cursor.current);
}
