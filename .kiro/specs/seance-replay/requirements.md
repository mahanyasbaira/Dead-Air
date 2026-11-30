# Requirements: the replay

> Lives in the kit (`packages/hindsight`, entries `ledger` and `replay`) and is used unchanged by both apps. Earlier drafts called it the replay; the product calls it the replay. Visual rules: `.kiro/steering/design-language.md`, section "The replay".

## Introduction
The debrief turns the event log into a worldline diagram that shows who knew what, when. It is the reason the product is useful and the hero image of the submission.

## Glossary
- **Worldline**: a vertical line for one role; time flows downward.
- **Signal**: a line from a send point on one worldline to its arrival point on the other; slope encodes delay.
- **Known set**: every fact a role had received or observed at a given sim-time.

## Requirements

### 1. Knowledge model
1. WHEN asked for a role's known set at time t, THE Engine SHALL return exactly the facts observed by or delivered intact to that role at or before t. (PBT)
2. THE known set of a role SHALL only grow as t increases. (PBT)
3. WHEN a frame was garbled, dropped or collided, THE Engine SHALL exclude its facts from the recipient's known set and list it as a lost signal.

### 2. Diagram
1. THE Replay SHALL draw one worldline per role in that role's line weight and style (no second hue), every signal as a line whose vertical span equals its delay, lost signals as a line in the loss colour that stops short of the receiver, and decisions as labelled nodes.
2. WHEN a decision node is selected, THE Replay SHALL highlight that role's known set at that moment and dim everything else, and SHALL list in text the facts that existed elsewhere but had not arrived.
3. WHEN the time scrubber moves, THE Replay SHALL update both known sets and the text summary for that instant.
4. THE layout function SHALL be pure: same log gives the same geometry. (PBT)
5. THE Replay SHALL place decision labels in a gutter outside the area the signal lines use, so that no label is crossed by a signal line, a worldline or an axis tick. (PBT: for any event log, no label box intersects one of those segments.)
6. THE Replay SHALL reserve a gutter inside the view box sized to the longest time label, so that the time axis is never clipped at any viewport width from 320 to 1920 px. (PBT: for any event log and any time format, every tick label lies inside the view box.)
7. THE time axis SHALL use whole units only. WHERE every tick label is a word followed by a number (for example "Minute 3"), THE Replay SHALL name the word once, as the axis title, and label the ticks with the numbers.
8. THE Replay SHALL show one legend, the same in both apps, in this order: a square is a decision, a circle is a fact, a line is a message, a dotted line in the loss colour did not arrive; WHERE there are two or more roles, it SHALL also say which line style belongs to which role.
9. WHERE the viewport is under 720 px, THE Replay SHALL open the text timeline by default and SHALL show the diagram at full scale in a frame that scrolls sideways. At any width the diagram SHALL NOT be drawn smaller than 0.85 of its full scale; below that the frame scrolls.
10. THE slider SHALL use a 2 px ink track and a 12 px square thumb, every focusable part of the diagram SHALL show focus as a 2 px ink outline, and the hint about the slider SHALL sit directly above it.
11. WHEN a decision is selected or the slider moves, THE sentences for that moment SHALL use plain verbs ("knew about", "still on the way to") and lists joined with "and", and SHALL be announced politely to screen readers.

### 3. Counterfactual
1. WHEN "clear line" is toggled, THE Replay SHALL replay the same log with zero delay and no loss and show, per decision, which additional facts the role would have had.
2. THE Replay SHALL NOT state what the player should have decided.
3. WHEN the clear line is on, THE Replay SHALL show a row only for a decision whose role would have had more; WHEN no decision would have had more, it SHALL show one sentence instead.
4. THE clear-line control SHALL be labelled "Show a clear line" and SHALL render only when the counterfactual section is on and the record holds a message that was delayed or did not arrive. An app with no lossy channel turns the section off; the kit's props are unchanged.

### 4. Sharing and facilitation
1. WHEN a run ends, THE Replay SHALL produce a link that reproduces the same Séance on another device with no server.
2. THE Replay SHALL show 3 scenario-specific discussion prompts and a one-paragraph plain-text summary that can be copied.
3. THE Replay SHALL be fully usable by keyboard and SHALL provide the same information as an ordered text timeline for screen readers.
4. THE summary's longest-delay sentence SHALL name the message and use that message's own send and arrival times.

### 5. Habits (facts, not scores)
1. WHEN a run ends, THE Replay SHALL show per role: number of transmissions, mean bytes and airtime per message, number of collisions that role caused, and number of received instructions that were read back before the next decision.
2. THE habit figures SHALL be computed by a pure function of the event log. (PBT: same log gives same figures; adding a collision never lowers the collision count.)
3. THE Replay SHALL present habit figures as plain counts with a one-line explanation of why the habit matters, and SHALL NOT rank roles, colour them good or bad, or produce a total score.
4. EVERY habit figure SHALL carry a unit. Byte counts SHALL be shown as characters. Time on the line SHALL use the unit named on the time axis, or "time units" when the axis names none. A figure the log cannot hold SHALL read as an em dash, with the reason given in text for screen readers.
5. THE Replay SHALL give two or three sentences per participant and SHALL keep the full habits table behind a disclosure.

### 6. Shared by both apps
1. THE Replay SHALL take only a kit event log and a list of participants as input, and SHALL contain no scenario text, role names or wording specific to either app.
2. WHEN there is a single participant (Night Desk), THE Replay SHALL draw the participant's line and one line per source of information (phone, door, group chat, handoff note), with the same signal and decision rules.
3. THE Replay SHALL be rendered as SVG with selectable text, and SHALL print legibly in black and white on one page.
