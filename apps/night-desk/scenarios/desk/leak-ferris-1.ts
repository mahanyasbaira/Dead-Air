// Mechanics for the leak night. Text lives in ../leak-ferris-1.ts.
// Seven items and nine actions; judged about six minutes of play for a first-time reader
// from those counts alone (the real-time length is a manual check, not run).
import type { DeskScript } from "../../src/model/types";

const script: DeskScript = {
  id: "leak-ferris-1",
  rev: 1,
  seed: 4301,
  order: 4,
  startClock: 22 * 60 + 50,
  endsAt: 40,
  tags: ["leak", "alarm"],
  summary: "A leak that spreads and an alarm that may not be real, with maintenance closed.",
  items: [
    { id: "n1", source: "staff", at: 0, kind: "note", fact: "Maintenance is closed tonight, from Ms Okoro's note" },
    { id: "c1", source: "chat", at: 3, kind: "message", fact: "A beep from the ceiling, in the floor chat" },
    { id: "p1", source: "phone", at: 8, kind: "message", fact: "Puddle by the laundry room, from Tobin" },
    { id: "d1", source: "door", at: 13, kind: "knock", fact: "The beep again, at the door" },
    { id: "p2", source: "phone", at: 19, kind: "call", needsProfessional: true, fact: "Water at Mina's doorway, from Mina" },
    { id: "c2", source: "chat", at: 24, kind: "message", fact: "The beeping stopped, in the floor chat" },
    { id: "d2", source: "door", at: 33, kind: "knock", fact: "Water past two doors, from Tobin" },
  ],
  actions: [
    { id: "check-note", label: "Read the handoff note", did: "You read the handoff note.", key: "7", kind: "respond", cost: 1, attention: "desk", requires: "n1", once: true },
    { id: "answer-chat", label: "Answer the floor chat", did: "You answered the floor chat.", key: "1", kind: "respond", cost: 2, attention: "busy", requires: "c1", once: true },
    { id: "text-tobin", label: "Text Tobin that you are on your way", did: "You texted Tobin that you're on your way.", key: "2", kind: "respond", cost: 3, attention: "busy", requires: "p1", once: true },
    { id: "go-laundry", label: "Go up and look at the laundry room corridor", did: "You went up to the laundry room corridor.", place: "at the laundry room corridor", key: "3", kind: "go", cost: 6, attention: "away", requires: "p1", once: true },
    { id: "answer-door", label: "Open the door to the student who knocked", did: "You opened the door to the student who knocked.", key: "4", kind: "respond", cost: 3, attention: "desk", requires: "d1", once: true },
    { id: "call-mina", label: "Call Mina back", did: "You called Mina back.", key: "5", kind: "respond", cost: 2, attention: "busy", requires: "p2", once: true },
    { id: "talk-tobin", label: "Talk to Tobin at the lounge door", did: "You talked to Tobin at the lounge door.", key: "6", kind: "respond", cost: 4, attention: "desk", requires: "d2", once: true },
    { id: "call-staff", label: "Phone Ms Okoro, the staff member on call", did: "You phoned Ms Okoro.", again: "Phone Ms Okoro again", key: "c", kind: "callStaff", cost: 3, attention: "busy" },
    { id: "log", label: "Write a log entry", did: "You wrote a log entry.", key: "l", kind: "log", cost: 2, attention: "busy" },
    { id: "wait", label: "Finish your page, then decide", did: "You finished your page.", key: "w", kind: "wait", cost: 2, attention: "desk" },
  ],
};

export default script;
