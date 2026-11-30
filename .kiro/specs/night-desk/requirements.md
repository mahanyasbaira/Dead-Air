# Requirements: Night Desk

## Introduction
A solo rehearsal of a resident assistant's duty night, for one person on one laptop. The mechanic is attention: things reach you through several sources, and doing anything takes simulated minutes during which other things arrive, wait, or are missed. The kit's channel models that. At the end the kit's replay shows what had reached you at each decision. Scripted, deterministic, no server. Visual rules: `.kiro/steering/design-language.md`. Content rules: `.kiro/steering/product.md`.

## Glossary
- **Source**: duty phone, door, floor group chat, handoff note from the previous RA, message from the staff member on call.
- **Item**: one thing arriving from a source (a call, a knock, a message).
- **Action**: something the player does that costs simulated time (answer, go to a room, call the staff member on call, write a log entry, wait).

## Requirements

### 1. Start
1. WHEN the app opens, THE App SHALL show one sentence saying who it is for, one line saying it is practice with invented scenarios, and one button. No sign-up. THE start screen SHALL name the player of the guided night: "You are Jo Marlowe, on duty tonight."
2. WHEN the player starts, THE App SHALL begin the shortest scenario as a guided first run: one instruction at a time, shown only until the player has done that thing once.
3. THE player SHALL make a first meaningful choice within 60 seconds of opening the app.
4. THE start screen SHALL say what happens and how long it takes, in one line: "Ten minutes. Texts, knocks and calls arrive while you're busy. Afterwards, see what you missed." This line is the only place that gives a length in minutes, and it means real minutes at the laptop. Everywhere else a night is placed by its clock times ("11:10 to 11:30 pm"), and no picker row, desk summary or scenario summary states a number of minutes. Every summary SHALL name the source each item actually reaches: a floor chat message reaches the floor chat, not the duty phone.
5. THE picker SHALL give each night one sentence saying what it trains, in place of its raw tags. EACH row SHALL show the night's clock span ("11:10 to 11:30 pm"), with the am or pm said once when both times share it. WHEN a night has been played to its end on this device, ITS row SHALL say "Played, N missed" for the latest run ("Played, nothing missed" when N is 0). A night not yet played SHALL show no such line.
6. THE picker SHALL have a "Back" link at its top left that returns to the start screen; Escape SHALL do the same.

### 2. The night
1. THE App SHALL show the current simulated time, the items that have reached the player, and the actions available now, on one screen without scrolling at 1280×720.
2. WHEN the player takes an action, THE App SHALL advance simulated time by that action's cost and deliver, queue or expire items according to the scenario and the kit's channel. (PBT: time never goes backwards; an item is delivered at most once.)
3. WHILE the player is away from the desk (an action marked as away), items from the duty phone and the door SHALL NOT be delivered; a missed call SHALL appear on return as a missed call with its time, not its content.
4. WHEN a scenario marks a moment as needing a professional, THE App SHALL always offer "call the staff member on call" among the actions. It SHALL NOT force it and SHALL NOT hide it.
5. WHEN the player writes a log entry, THE App SHALL let them choose which known facts to include and SHALL record the entry with its simulated time.
6. A night SHALL end within 8 real minutes for a first-time player.
7. WHEN the guided night reaches step 3, THE desk SHALL offer "Go to 206" (10 minutes, away from the desk). WHILE the player is away, ONE message SHALL arrive on the duty phone and be lost before they return. (PBT: for every seed, the guided night played along the guide, which includes "Go to 206", ends with exactly one missed item, and it is that message.)
8. EVERY action SHALL add a line to a "You did" list on the night screen, with the time it started and its outcome in the second person ("11:20 pm You phoned Ms Alder. …"). A log entry's line SHALL name the facts written down.
9. "Phone Ms Alder" SHALL be offered until it is taken, then as "Phone Ms Alder again", with the earlier call shown in the "You did" list. The staff call SHALL stay offered in every state of a night in progress (2.4).
10. THE guide SHALL show one instruction per step until the guided night ends, and the clock SHALL show the end time beside it ("Ends 11:30 pm").
11. WHEN the night ends, THE night screen SHALL show "11:30 pm. Your shift is handed over." (the night's end time) and one button, "See what you knew", with focus, which opens the replay. No action is offered after the end.
12. THE log panel SHALL use styled checkboxes (16 px ink squares, 2 px radius, ink tick) and SHALL name each fact by its content, source and time ("Music in 206, from Priya at 11:10 pm"), not by the source's name alone. The "You did" line of a log entry SHALL use the same names.
13. THE guide instruction SHALL be styled as a coach note set apart from the question: a 13 px "Guide" label above the instruction and a grey rule beside it, in regular weight.
14. THE night screen SHALL carry one hint line explaining the keys: "Numbers answer what reached you. Letters are always there." It SHALL be true of every shipped night: every action with a number key needs something that reached you or an earlier action, and every action with a letter key is offered in every state of a night in progress.

### 3. Sound
1. WHERE voice clips exist for an item, THE App SHALL play the clip and show its full transcript at the same time.
2. THE App SHALL be fully playable muted, and SHALL play nothing before the first user gesture.

### 4. After the night
1. WHEN the player presses "See what you knew" at the end of the night (2.11), THE App SHALL open the replay with no further question. A finished night restored from storage or a link SHALL open the replay directly.
2. THE replay page SHALL read as a document: a one-paragraph plain summary, the diagram, then for each decision one sentence stating what had reached the player and what was still on its way or missed.
3. THE App SHALL show three habits as plain figures with one line each on why they matter: time from arrival to acknowledgement, what was written down compared with what was known, and time from a needs-a-professional moment to the call (or that no call was made). No score, no grade, no colour judgement.
4. THE App SHALL offer "play it again" and "choose another night", and a link that reproduces this replay on another device with no server.
5. WHEN a night ended with a missed item, THE replay SHALL open on the first missed item: the replay's cursor SHALL open at the minute the player was back (the end of the action during which it arrived), with its loss line drawn; the item SHALL be named by kind, source and time only ("Message on the duty phone, 11:24 pm"); and one sentence names where the player was and what happened to it ("At 11:24 pm you were at 206. This message reached the duty phone and was never read."). The missed item's text SHALL NOT be shown, there or anywhere in the replay.
6. THE player's lane in the replay SHALL read "You (<player name>)", for example "You (Jo Marlowe)".
7. EVERY call to the staff member on call SHALL be drawn as a line from the player's lane to the staff member's lane, and her answer as a line back that reaches the player when the call ends.
8. THE summary and the "Time to call the staff member" habit SHALL be computed from the same call event and SHALL never contradict each other. WHERE a night has no marked moment, the habit SHALL say "This night did not need a call." followed by the call's time if one was made.
9. A habit whose figures are all zero SHALL be replaced by one plain sentence ("You acted on everything the minute it reached you.").
10. All copy on the night screen and the replay page SHALL address the player as "you".

### 5. Scenarios
1. THE App SHALL ship at least four nights: a guided short one, and three of about six minutes, drawn from noise, lockout, roommate conflict, guest rules, a leak, an ambiguous alarm.
2. Every scenario SHALL be invented and SHALL name no real institution, policy or procedure. Topics listed as out of scope in the product steering SHALL NOT appear.
3. WHEN more than seven nights exist, THE picker SHALL offer one search field and plain text filters that apply as the player types.
4. THE same scenario and the same choices SHALL always produce the same replay. (PBT)

### 6. Access
1. Every action SHALL be reachable by keyboard, with a visible key hint and visible focus.
2. WHERE the user prefers reduced motion, THE App SHALL change state instantly.
3. WHEN the page is reloaded mid-night, THE App SHALL restore the night from its event log.
4. WHERE the viewport is under 720 px, THE night screen SHALL be one column in this order: the actions, then "Reached you", then "You did". THE document order SHALL be the same at every width (header, the actions, "Reached you", "You did"), so a screen reader and the keyboard meet them in the order they are seen. THE page SHALL scroll as a whole, with no inner scroll areas and no fixed height, and SHALL use 16 px side gutters. No choice text or cost SHALL be clipped at 320 px: each cost sits on its own row under the choice.
5. WHERE the viewport is 720 px or wider, the actions SHALL sit in the left column and "Reached you" in the right, with "You did" under "Reached you" in the same column, so reading left to right follows the document order.
6. Every button, checkbox row and link SHALL have a touch target at least 44 px tall.
7. Programmatic focus SHALL NOT draw an outline on the clock heading; keyboard focus on every control SHALL still draw the 2 px ink outline.
8. THE guide's progress line SHALL span the full width of the viewport at every width.
