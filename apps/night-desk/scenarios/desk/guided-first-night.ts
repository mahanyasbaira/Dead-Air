// Mechanics for the guided first night. Text lives in ../guided-first-night.ts.
// Along the guide you leave for 206 at 11:18 pm and are back at 11:28 pm; Sam's
// text reaches the duty phone at 11:24 pm, while you are away, and is lost.
import type { DeskScript } from "../../src/model/types";

const script: DeskScript = {
  id: "guided-first-night",
  rev: 3,
  seed: 4101,
  order: 1,
  startClock: 23 * 60 + 10,
  endsAt: 20,
  guided: true,
  tags: ["noise", "guided"],
  summary: "A noise complaint, and what reaches you while you're away.",
  items: [
    { id: "i1", source: "phone", at: 0, kind: "message", fact: "Music in 206, from Priya" },
    { id: "i2", source: "chat", at: 3, kind: "message", fact: "Bass from 206, in the floor chat" },
    { id: "i3", source: "phone", at: 14, kind: "message", fact: "Sam locked out, from Sam" },
  ],
  actions: [
    {
      id: "read-text",
      label: "Read the text and tell Priya you're on your way",
      did: "You told Priya you're on your way.",
      key: "1",
      kind: "respond",
      cost: 5,
      attention: "busy",
      requires: "i1",
      once: true,
    },
    {
      id: "reply-chat",
      label: "Answer the floor chat",
      did: "You told the floor chat you're dealing with 206.",
      key: "2",
      kind: "respond",
      cost: 3,
      attention: "busy",
      requires: "i2",
      once: true,
    },
    {
      id: "go-206",
      label: "Go to 206",
      did: "You went to 206. They turned the music down.",
      place: "at 206",
      key: "3",
      kind: "go",
      cost: 10,
      attention: "away",
      after: "reply-chat",
      once: true,
    },
    {
      id: "call-staff",
      label: "Phone Ms Alder, the staff member on call",
      again: "Phone Ms Alder again",
      did: "You phoned Ms Alder. She said to log it and call again if it gets worse.",
      key: "c",
      kind: "callStaff",
      cost: 3,
      attention: "busy",
    },
    { id: "log", label: "Write a log entry", did: "You wrote a log entry.", key: "l", kind: "log", cost: 2, attention: "busy" },
    { id: "wait", label: "Wait a couple of minutes", did: "You waited two minutes.", key: "w", kind: "wait", cost: 2, attention: "desk" },
  ],
  guide: [
    { id: "g1", text: "Read Priya's text and choose what to do.", done: { actionId: "read-text" } },
    { id: "g2", text: "A chat message reached you while you were busy. Answer it.", done: { actionId: "reply-chat" } },
    { id: "g3", text: "Go to 206 and ask them to turn the music down.", done: { actionId: "go-206" } },
    { id: "g4", text: "You're back. Check what reached you, then write down what you know.", done: { kind: "log" } },
  ],
};

export default script;
