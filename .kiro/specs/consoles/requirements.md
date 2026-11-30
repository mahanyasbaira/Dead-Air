# Requirements: Dead Air interface

> This file replaces the earlier "consoles" requirements. `design.md` and `tasks.md` in this folder were generated from the old version (a CRT teletype and a pager) and must be regenerated from this one. Visual rules: `.kiro/steering/design-language.md`. The modem itself is specified in `signal-chain`.

> **Change, 2026-12-01 (Batch 5).** Clauses 1.1, 3.1, 3.2 and 3.6 are reworded; 1.5 to 1.7, 3.7 to 3.9, 4.4 to 4.11 and 6.4 are new. Clause 1.2 is kept as written. Clause 1.5 was reworded again after the 2026-12-01 review: the notice now says it does not replace an organisation's own training, as `product.md` requires. After the same review, clauses 1.2, 3.4, 3.6 and 3.7 were tightened (1.2 now says what was observed, stops the sound on mute and marks a failed run's bytes; 3.4 and 3.6 remove and mark unchecked text; 3.7 holds a drawn window under reduced motion and names the strip only where the state is not printed). Correctness properties P8 to P12 in `design.md` cover the new clauses; tasks 15 to 30 in `tasks.md` implement them.

## Introduction

Dead Air is the kit's second application: two people, two devices, and a link made of sound. The interface is quiet and typographic. The only instrument on screen is the line itself.

## Requirements

### 1. Start, and one person alone

1. WHEN the app opens, THE App SHALL show the title "Dead Air", the sentence "Two people, one bad line. Practise passing a message when only sound gets through.", "Hear it" (one device) as the one primary action, "Solo" as a secondary button, and "Two tabs" and "Two devices (experimental)" as text links. The word "experimental" SHALL be dropped only once the two-device audio check (signal-chain C3) has passed.
2. WHEN a person alone chooses "Hear it", THE App SHALL send a short message through the speaker, decode it from the same device's microphone, and show the bytes arriving, within 20 seconds of opening the app. IF the microphone does not pick up the speaker, THEN THE App SHALL say in text what it observed, not a cause it cannot know, and play the same demonstration over the simulated channel. WHEN mute is turned on while the demonstration plays through the speaker, THE App SHALL stop the sound at once and finish over the simulated channel, saying that sound is muted. IF the demonstration fails, THEN every character it shows SHALL be marked unreadable.
3. WHEN microphone permission is denied or unavailable, THE App SHALL fall back to the simulated channel and say so in one sentence.
4. THE App SHALL offer a solo run against a scripted partner that reaches the replay in under four minutes.
5. THE App SHALL show the notice "Fiction. Practice drill. It does not replace your organisation's own training." once, on the start screen, and on no other screen. The text SHALL be read from the scenario's `simulationNotice`, so the app holds one copy of it.
6. WHEN a saved run is resumed, THE App SHALL show "Resumed your saved run." with a "Start over" button beside it. "Start over" SHALL clear the saved run and return to the start screen.
7. WHEN a drill has been ended and the page is reloaded, THE App SHALL reopen that drill's replay, not the console.

### 2. Pairing

1. WHEN two devices choose "Two devices", THE App SHALL pair them by sound alone: one plays a short handshake, the other answers, and each shows the other's role. No code to type, no network.
2. WHEN pairing fails three times, THE App SHALL offer "Two tabs" with one sentence explaining why.

### 3. The line

1. THE App SHALL show the state of the line in words, exactly "Line: quiet", "Line: sending", "Line: receiving" or "Line: collision", and as one thin level trace (3.7). No spectrum display, no decoration.
2. WHEN the player writes a message, THE App SHALL limit it to 64 bytes and show "About N characters left" as the player types, where N is the bytes left. Airtime is shown in the replay and beside received messages, not in the composer.
3. WHEN a message arrives damaged, THE App SHALL show it with the unreadable bytes marked, never hidden and never silently corrected.
4. WHEN the player sends while the line shows `receiving`, THE App SHALL send anyway, record a collision for both sides, and state in text that the line was busy. WHERE the link decodes sound, the part of the incoming message decoded so far SHALL be removed when this device starts sending, and the line SHALL no longer show `receiving`.
5. THE App SHALL provide a one-key read-back that transmits the last received message prefixed `RB:`; the kit SHALL record it as a read-back.
6. WHERE the link decodes sound ("Hear it", "Two devices"), received text SHALL appear at the rate it is decoded, character by character. WHERE the line is simulated, a received message SHALL appear whole, with its airtime beside it. WHERE the user prefers reduced motion, decoded text SHALL appear at once. Text still being decoded has not passed its checksum and SHALL be shown in grey with the words "Still arriving, not checked.", so it cannot be taken for a message that arrived.
7. WHILE the line is sending or receiving, THE console SHALL show one thin level strip. WHERE the level is measured (sound), the strip SHALL draw the measured level; WHERE the line is simulated, it SHALL draw only whether the carrier is on, never an invented level. WHERE the user prefers reduced motion, the strip SHALL be static: after each state change it draws the first window that holds a reading and keeps it until the next state change. WHERE the line state is already printed in words beside the strip, the strip SHALL be hidden from assistive technology; elsewhere its accessible name SHALL be the line state.
8. WHERE no signal level is measured, THE console SHALL show no signal-level text.
9. THE message box SHALL have the placeholder "e.g. Wind picking up at the stage".

### 4. The drill

1. Each role SHALL see only its own part of the scenario and the messages that reached it intact.
2. WHEN a beat asks for a decision, THE App SHALL record the choice with its simulated time and SHALL NOT say whether it was right.
3. WHEN the drill ends, both devices SHALL open the kit's replay. Each device holds only its own log; THE App SHALL merge the two logs by sound or by a link, and SHALL show a one-sided replay clearly labelled as such if the merge does not happen.
4. THE two roles SHALL be named "Booth" and "Tower" everywhere: role screen, consoles, replay and debrief.
5. THE App SHALL show time as "Minute N of M" in the console and "minute N" in sentences, in whole minutes, and SHALL never show "sim-minute".
6. WHEN the player sends a message, THE console SHALL add it to a "Sent" list in the player's own words with its state: "On air", "Arrived", "Arrived damaged", "Lost in a collision", "Lost", or, where this device cannot know the outcome, "Sent".
7. Scenario text SHALL address the player as "you" and SHALL contain none of "(fictional)", "pretend", "make-believe", "Discussion only", "not policy" or "sim-minute".
8. WHEN 10 seconds pass on the console with nothing arriving and the drill not finished, THE App SHALL offer "Next minute" (key N), which moves the drill to its next beat and is recorded in the log.
9. WHEN the player chooses "See the replay" before the last beat, THE App SHALL ask "End the drill at minute N?" in place, with "End the drill" and "Keep going". No modal.
10. Decision options SHALL use the same choice-button style as Night Desk's actions: a bordered control per option, the key in mono, then the label.
11. THE console SHALL say "Time moves when a message arrives." once, and nowhere else.

### 5. Listener

1. THE App SHALL offer a listen-only mode that decodes and shows traffic from both roles with times and never transmits.

### 6. Access and resilience

1. Every action SHALL be reachable by keyboard with visible focus; every sound SHALL have a text equivalent; one mute control SHALL always be visible.
2. WHEN the page is reloaded mid-drill, THE App SHALL restore from its event log.
3. THE App SHALL work offline after first load.
4. THE text twin of every sound SHALL appear inside the console as one polite live line, showing the latest line only, not as a log at the foot of the page.
