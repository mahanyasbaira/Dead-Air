import type { Scenario } from "hindsight";

/**
 * "Static on Channel 9": a small radio crew covers an outdoor festival.
 *
 * Invented from start to finish: the crew, the festival and the drill. It
 * describes no real organisation, procedure or alert.
 *
 * The timeline is the single source of truth. The dead air is the gap between
 * msg-created-wind (minute 2) and msg-delivered-wind (minute 5).
 *
 * Role ids stay `dispatch` and `field` so saved runs and share links keep
 * working; the names on screen are Booth and Tower.
 */
export const staticOnChannel9: Scenario = {
  id: "static-on-channel-9",
  title: "Static on Channel 9",
  simulationNotice: "Fiction. Practice drill. It does not replace your organisation's own training.",
  summary:
    "You and a partner run a small radio crew at an outdoor festival. " +
    "One weather note takes a while to get through.",
  roles: [
    {
      id: "dispatch",
      name: "Booth",
      blurb: "You sit at the base table. Notes reach you first.",
    },
    {
      id: "field",
      name: "Tower",
      blurb: "You are at the stage. You learn what Booth knows only by radio.",
    },
  ],
  events: [
    {
      id: "evt-01-brief",
      type: "info",
      simTime: 0,
      audience: "all",
      title: "The drill begins",
      body: "The festival is calm and the sky is clear.",
    },
    {
      id: "evt-02-field-note",
      type: "info",
      simTime: 1,
      audience: "field",
      title: "A gust at the stage",
      body: "A gust knocks a banner over beside the stage. Only you have seen it.",
    },
    {
      id: "msg-created-wind",
      type: "message_created",
      simTime: 2,
      audience: "dispatch",
      title: "You write a wind note",
      body:
        "You send Tower a note: \"Wind picking up at the stage. Consider pausing the acoustic set.\" " +
        "The link is poor.",
      linkedTo: "msg-delivered-wind",
    },
    {
      id: "evt-03-crowd",
      type: "info",
      simTime: 3,
      audience: "all",
      title: "The crowd grows",
      body: "More people are arriving at the stage.",
    },
    {
      id: "msg-delivered-wind",
      type: "message_delivered",
      simTime: 5,
      audience: "field",
      title: "The wind note arrives",
      body: "Booth's wind note reaches you now, three minutes after it was written. That gap is the dead air.",
      linkedTo: "msg-created-wind",
    },
    {
      id: "evt-04-debrief",
      type: "debrief",
      simTime: 6,
      audience: "all",
      title: "The drill ends",
      body: "See who knew what, and when.",
    },
  ],
  decisionPrompts: {
    dispatch: {
      prompt: "What do you write in the log before the drill ends?",
      options: [
        { id: "d-hold", label: "Suggest holding the acoustic set" },
        { id: "d-continue", label: "Suggest carrying on as planned" },
        { id: "d-ask", label: "Ask Tower for a status check" },
      ],
    },
    field: {
      prompt: "What do you do at the stage before the drill ends?",
      options: [
        { id: "f-pause", label: "Pause the acoustic set" },
        { id: "f-watch", label: "Keep going and watch the banners" },
        { id: "f-radio", label: "Radio Booth for more" },
      ],
    },
  },
  discussionPrompts: [
    "When did each of you first know about the wind? How long was the gap?",
    "Did either of you decide before the note arrived? What changed after it did?",
    "What habit would shorten the dead air next time?",
  ],
};
