/* Hindsight pitch deck. Build: node presentation/engine/scripts/build.mjs presentation/hindsight.deck.js presentation/hindsight.html */
window.DECK = (function () {
  const C = {
    paper: "#F5F2EA", ink: "#1A1916", grey: "#6B6760", faint: "#B9B4A8", rule: "#D9D4C7", loss: "#9A3B26",
  };
  const theme = {
    bg: C.paper, ink: C.ink, accent: C.ink,
    fonts: {
      text: { family: '"Plex Sans", system-ui, sans-serif', weight: 400 },
      textMed: { family: '"Plex Sans", system-ui, sans-serif', weight: 500 },
      mono: { family: '"Plex Mono", ui-monospace, monospace', weight: 400 },
      arial: { family: "Arial, Helvetica, sans-serif", weight: 400 },
      arialBold: { family: "Arial, Helvetica, sans-serif", weight: 700 },
    },
  };
  const fontFiles = [
    { family: "Plex Sans", weight: 400, path: "../apps/night-desk/public/fonts/IBMPlexSans-Regular.woff2" },
    { family: "Plex Sans", weight: 500, path: "../apps/night-desk/public/fonts/IBMPlexSans-Medium.woff2" },
    { family: "Plex Mono", weight: 400, path: "../apps/night-desk/public/fonts/IBMPlexMono-Regular.woff2" },
  ];

  /* shared drawing helpers */
  const line = (g, x1, y1, x2, y2, color, w = 2, dash) => {
    g.save(); g.strokeStyle = color; g.lineWidth = w; if (dash) g.setLineDash(dash);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore();
  };
  const dot = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const square = (g, x, y, r, color) => { g.fillStyle = color; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const label = (A, g, str, x, y, o = {}) => A.text(g, str, { x, y, size: 26, role: "mono", color: C.grey, ...o });

  /* the night timeline is shared by two scenes: 10:00 pm to 1:00 am */
  const T0 = 22 * 60, T1 = 25 * 60;
  const tx = (min, x0, x1) => x0 + ((min - T0) / (T1 - T0)) * (x1 - x0);
  const clock = (min) => { const h = Math.floor(min / 60) % 24, m = Math.round(min % 60); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 && h < 24 ? "pm" : "am"}`; };
  const LANES = ["You", "Phone", "Door", "Texts"];
  const EVENTS = [
    { lane: 1, at: 22 * 60 + 6, what: "Lockout", reached: true },
    { lane: 2, at: 22 * 60 + 41, what: "Noise in 312", reached: true },
    { lane: 3, at: 23 * 60 + 18, what: "206: can someone come up?", reached: false },
    { lane: 1, at: 23 * 60 + 52, what: "Staff on call", reached: true },
  ];
  const BUSY = { from: 22 * 60 + 45, to: 23 * 60 + 40, what: "In 312" };

  function drawLanes(A, g, s, o) {
    const { x0, x1, y0, gap, axisK, evK, lossK, compact } = o, ls = o.ls || 1;
    for (let i = 0; i < LANES.length; i++) {
      const y = y0 + i * gap;
      line(g, x0, y, x0 + (x1 - x0) * axisK, y, i === 0 ? C.ink : C.rule, i === 0 ? 2 : 1.5);
      label(A, g, LANES[i], x0 - 30, y - 15 * ls, { align: "right", size: 26 * ls, color: i === 0 ? C.ink : C.grey, alpha: axisK });
    }
    for (let h = T0; h <= T1; h += 60) {
      const x = tx(h, x0, x1);
      // event labels hang under their lane, so the hours sit below the lowest one
      label(A, g, clock(h), x, y0 + gap * (LANES.length - 1) + (compact ? 44 : 76) * ls, { align: "center", size: 22 * ls, alpha: axisK });
    }
    // you are busy: a filled bar on your lane
    const bk = evK(1.5, 3.5);
    if (bk > 0) {
      const bx0 = tx(BUSY.from, x0, x1), bx1 = tx(BUSY.to, x0, x1);
      g.fillStyle = C.ink; g.fillRect(bx0, y0 - 9, (bx1 - bx0) * bk, 18);
      if (!compact) label(A, g, BUSY.what, bx0, y0 - 56 * ls, { size: 26 * ls, color: C.ink, alpha: bk });
    }
    EVENTS.forEach((e, i) => {
      const x = tx(e.at, x0, x1), y = y0 + e.lane * gap;
      const k = e.reached ? evK(i * 1.1, i * 1.1 + 1.2) : lossK;
      if (k <= 0) return;
      const color = e.reached ? C.ink : C.loss;
      square(g, x, y, 8, color);
      // the signal travels up toward your lane; a lost one stops short
      const reach = e.reached ? 1 : 0.55;
      line(g, x, y, x, mix(y, y0, Math.min(k, reach)), color, 2.5, e.reached ? null : [2, 0]);
      if (e.reached && k >= 1) dot(g, x, y0, 7, C.ink);
      if (!compact) label(A, g, e.what, x + 16, y + 14, { size: 24 * ls, color: e.reached ? C.grey : C.loss, alpha: Math.min(1, k * 2) });
    });
  }
  const mix = (a, b, t) => a + (b - a) * t;

  /* the same night for the vertical cut: one column per lane, time flowing down */
  const COLS = [260, 460, 660, 860];
  const ty = (min, y0, y1) => y0 + ((min - T0) / (T1 - T0)) * (y1 - y0);
  function drawLanesV(A, g, s, o) {
    const { y0, y1, axisK, evK, lossK, compact } = o;
    COLS.forEach((x, i) => {
      line(g, x, y0, x, y0 + (y1 - y0) * axisK, i === 0 ? C.ink : C.rule, i === 0 ? 2 : 1.5);
      label(A, g, LANES[i], x, y0 - 56, { align: "center", size: 30, color: i === 0 ? C.ink : C.grey, alpha: axisK });
    });
    for (let h = T0; h <= T1; h += 60) label(A, g, clock(h), COLS[0] - 30, ty(h, y0, y1) - 14, { align: "right", size: 26, alpha: axisK });
    const bk = evK(1.5, 3.5);
    if (bk > 0) {
      const b0 = ty(BUSY.from, y0, y1), b1 = ty(BUSY.to, y0, y1);
      g.fillStyle = C.ink; g.fillRect(COLS[0] - 9, b0, 18, (b1 - b0) * bk);
      if (!compact) label(A, g, BUSY.what, COLS[0] + 24, b0 + 24, { size: 30, color: C.ink, alpha: bk });
    }
    EVENTS.forEach((e, i) => {
      const x = COLS[e.lane], y = ty(e.at, y0, y1);
      const k = e.reached ? evK(i * 1.1, i * 1.1 + 1.2) : lossK;
      if (k <= 0) return;
      const color = e.reached ? C.ink : C.loss;
      square(g, x, y, 9, color);
      const reach = e.reached ? 1 : 0.55;
      line(g, x, y, mix(x, COLS[0], Math.min(k, reach)), y, color, 2.5);
      if (e.reached && k >= 1) dot(g, COLS[0], y, 8, C.ink);
      // labels sit above their signal, to the right of the square, except on the last column
      const last = e.lane === COLS.length - 1;
      if (compact) return;
      // a paper knock-out behind the label, so a lane rule it crosses never runs through the letters
      const lx = last ? x - 18 : x + 18, ly = y - 44;
      g.font = A.font("mono", 28); const w = g.measureText(e.what).width;
      g.fillStyle = C.paper; g.fillRect(last ? lx - w - 6 : lx - 6, ly - 4, w + 12, 36);
      label(A, g, e.what, lx, ly, { size: 28, align: last ? "right" : "left", color: e.reached ? C.grey : C.loss, alpha: Math.min(1, k * 2) });
    });
  }

  /* shot 2 of video/SHOTS.md says this sentence; the cold open shows it word for word */
  /* the stop-hook story: the fix made the suite pass again (docs/KIRO-USAGE.md); the 1,277 total came later */
  const FIXED = "✓ fixed · all tests pass";
  const PROBLEM = "New RAs face their first duty night with no rehearsal, and learn only afterwards what they missed.";

  /* Shot 7: every number here is read from a file in this repository; the source is printed under it.
     - 1,277 tests and the per-package counts: `pnpm test`, recorded in docs/RESULTS.md ("Final task audit").
     - 6 specs: the folders in .kiro/specs/. 5 hooks: the files in .kiro/hooks/.
     TODO beats: `value: null` keeps a beat out of the deck entirely. Fill one only when a committed file
     proves it, and put that file in `source`. */
  const NUMBERS = {
    tests: { value: "1,277", label: "tests pass", detail: "kit 309 · Night Desk 325 · Dead Air 566 · tooling 77", source: "pnpm test · docs/RESULTS.md" },
    specs: { value: "6", label: "specs", source: ".kiro/specs/" },
    hooks: { value: "5", label: "hooks", source: ".kiro/hooks/" },
    // TODO: the two-device sound test (signal-chain C3). Example shape: { value: "9 of 10", label: "messages across a room", source: "docs/RESULTS.md" }
    device: { todo: true, value: null, label: "", source: "" },
    // TODO: RA practice sessions and one quote. Example shape: { value: "4", label: "RAs played a night", quote: "", source: "docs/RESULTS.md" }
    ra: { todo: true, value: null, label: "", quote: "", source: "" },
  };
  function numbersScene() {
    const beats = [], notes = [], at = {};
    const add = (key, beat, note) => { if (NUMBERS[key].value == null) return; at[key] = beats.length; beats.push(beat); notes.push(note); };
    add("tests", { dur: 3, hold: 5 }, "One thousand two hundred and seventy-seven tests, every one passing, across the kit and both apps.");
    add("specs", { dur: 2.5, hold: 9.5 }, "Six specs and five hooks. Those are the files in the repository, not an estimate.");
    add("device", { dur: 2.5, hold: 5 }, "TODO: the two-device result, once it has been run and recorded.");
    add("ra", { dur: 2.5, hold: 6 }, "TODO: the RA sessions and one quote, once they have happened and are recorded.");
    const k = (s, key, t0, t1, f) => (at[key] == null ? 0 : s.k(at[key], t0, t1, f));
    const big = (A, g, n, x, y, kk, size) => {
      A.text(g, n.value, { x, y, size, role: "textMed", color: C.ink, reveal: kk });
      return y + size * 1.05;
    };
    return {
      id: "numbers", title: "The numbers", enterWith: "fade", beats, notes,
      create(A) {
        return {
          // vertical cut, 1080x1920
          drawPortrait(g, s) {
            A.text(g, "What the repository records", { x: 80, y: 160, size: 40, color: C.grey, reveal: k(s, "tests", 0, 1) });
            const kt = k(s, "tests", 0.2, 1.6, A.ease.out3);
            if (kt > 0) {
              const t = NUMBERS.tests;
              big(A, g, t, 70, 240, kt, 240);
              A.text(g, t.label, { x: 80, y: 520, size: 60, role: "textMed", reveal: k(s, "tests", 0.6, 2) });
              A.text(g, t.detail.replace(" · Dead Air", "\nDead Air"), { x: 80, y: 630, size: 30, role: "mono", color: C.grey, maxWidth: 920, leading: 1.4, reveal: k(s, "tests", 1.2, 2.6) });
              label(A, g, t.source, 80, 740, { size: 24, color: C.grey, alpha: k(s, "tests", 1.6, 3) });
            }
            line(g, 80, 830, 80 + 920 * k(s, "specs", 0, 1.2), 830, C.rule, 1.5);
            const row = ["specs", "hooks", "device"].filter((key) => NUMBERS[key].value != null);
            row.forEach((key, i) => {
              const n = NUMBERS[key], beat = key === "hooks" ? "specs" : key, lag = key === "hooks" ? 0.4 : 0;
              const kk = k(s, beat, 0.2 + lag, 1.6 + lag, A.ease.out3);
              if (kk <= 0) return;
              const x = 80 + (i % 2) * 480, y = 880 + Math.floor(i / 2) * 400;
              big(A, g, n, x - 6, y, kk, 150);
              A.text(g, n.label, { x, y: y + 170, size: 40, role: "textMed", maxWidth: 440, alpha: kk });
              label(A, g, n.source, x, y + 230, { size: 24, alpha: kk });
            });
            const n = NUMBERS.ra, kr = k(s, "ra", 0, 1.6);
            if (n.value != null && kr > 0) {
              A.text(g, `${n.value} ${n.label}${n.quote ? ` · “${n.quote}”` : ""}`, { x: 80, y: 1680, size: 34, maxWidth: 920, reveal: kr });
              label(A, g, n.source, 80, 1840, { size: 24, alpha: kr });
            }
          },
          draw(g, s) {
            A.text(g, "What the repository records", { x: 160, y: 110, size: 40, color: C.grey, reveal: k(s, "tests", 0, 1) });
            // tests: one large row
            const kt = k(s, "tests", 0.2, 1.6, A.ease.out3);
            if (kt > 0) {
              const t = NUMBERS.tests;
              big(A, g, t, 150, 190, kt, 240);
              A.text(g, t.label, { x: 860, y: 338, size: 60, role: "textMed", reveal: k(s, "tests", 0.6, 2) });
              A.text(g, t.detail, { x: 160, y: 470, size: 30, role: "mono", color: C.grey, reveal: k(s, "tests", 1.2, 2.6) });
              label(A, g, t.source, 160, 524, { size: 22, color: C.grey, alpha: k(s, "tests", 1.6, 3) });
            }
            // second row: specs, hooks, then the device result once it exists
            const row = ["specs", "hooks", "device"].filter((key) => NUMBERS[key].value != null);
            line(g, 160, 600, 160 + 1600 * k(s, "specs", 0, 1.2), 600, C.rule, 1.5);
            row.forEach((key, i) => {
              const n = NUMBERS[key], beat = key === "hooks" ? "specs" : key, lag = key === "hooks" ? 0.4 : 0;
              const kk = k(s, beat, 0.2 + lag, 1.6 + lag, A.ease.out3);
              if (kk <= 0) return;
              const x = 160 + i * 560;
              big(A, g, n, x - 6, 640, kk, 150);
              A.text(g, n.label, { x, y: 810, size: 40, role: "textMed", maxWidth: 500, alpha: kk });
              label(A, g, n.source, x, 870, { size: 22, alpha: kk });
            });
            // RA sessions: a sentence and a quote along the bottom, once they exist
            const n = NUMBERS.ra, kr = k(s, "ra", 0, 1.6);
            if (n.value != null && kr > 0) {
              A.text(g, `${n.value} ${n.label}${n.quote ? ` · “${n.quote}”` : ""}`, { x: 160, y: 950, size: 34, maxWidth: 1600, reveal: kr });
              label(A, g, n.source, 160, 1000, { size: 22, alpha: kr });
            }
          },
        };
      },
    };
  }

  const scenes = [
    /* 1. Cold open: a dull training slide. A message arrives in the corner and leaves unanswered. */
    {
      id: "agenda", title: "Duty night training", bg: "#ffffff",
      beats: [{ dur: 0.5, hold: 4 }, { dur: 6, hold: 2 }, { dur: 4, hold: 6 }],
      notes: [
        "Duty night training. Here is the agenda.\n(Read it flatly. Let the slide be boring.)",
        "Introduction, policies, scenarios, questions.\n(Keep reading the bullets. Do not look at the corner.)",
        "Did anyone see the message in the corner? It asked for help and then it was gone. New RAs face their first duty night with no rehearsal, and learn only afterwards what they missed.",
        // the same problem sentence as shot 2 in video/SHOTS.md; keep them identical
      ],
      create(A) {
        return {
          // vertical cut, 1080x1920: the same slide, set for a tall screen
          drawPortrait(g, s) {
            const drain = s.k(2, 0, 1.4);
            g.globalAlpha = 1 - drain;
            g.fillStyle = "#1f4e79"; g.fillRect(0, 0, 1080, 260);
            A.text(g, "Duty Night Training", { x: 80, y: 120, size: 72, role: "arialBold", color: "#ffffff" });
            const bullets = ["Introduction", "Residence life policies", "Scenarios and procedures", "Questions"];
            bullets.forEach((b, i) => {
              A.text(g, "•  " + b, { x: 100, y: 420 + i * 130, size: 56, role: "arial", color: "#222222", reveal: s.k(0, 0, 0.5, A.ease.lin) });
            });
            g.fillStyle = "#1f4e79"; g.fillRect(0, 1800, 1080, 120);
            A.text(g, "Residential Education  |  Fall Training  |  Slide 2", { x: 80, y: 1842, size: 26, role: "arial", color: "#ffffff" });
            const inK = s.k(1, 0.6, 1.4, A.ease.out3), outK = s.k(1, 4.2, 5.6);
            const a = inK * (1 - outK);
            if (a > 0) {
              g.save(); g.globalAlpha = a * (1 - drain);
              const x = 520 + (1 - inK) * 560, y = 1440;
              g.fillStyle = "rgba(30,30,30,.92)"; g.beginPath(); g.roundRect(x, y, 480, 210, 26); g.fill();
              A.text(g, "206 · 11:18 pm", { x: x + 32, y: y + 30, size: 30, role: "textMed", color: "#bdbdbd" });
              A.text(g, "can someone come up? it's getting bad in here", { x: x + 32, y: y + 80, size: 34, role: "text", color: "#ffffff", maxWidth: 420, leading: 1.2 });
              g.restore();
            }
            g.globalAlpha = 1;
            if (drain > 0) {
              A.text(g, "Did you see it?", { x: 540, y: 640, size: 120, role: "textMed", align: "center", color: C.ink, reveal: s.k(2, 0.6, 2.2) });
              A.text(g, PROBLEM, { x: 540, y: 880, size: 52, align: "center", color: C.grey, maxWidth: 900, leading: 1.3, reveal: s.k(2, 1.8, 3.6) });
            }
          },
          draw(g, s) {
            const drain = s.k(2, 0, 1.4);
            g.globalAlpha = 1 - drain;
            // the template look, on purpose
            const v = A.view;
            g.fillStyle = "#1f4e79"; g.fillRect(v.x0, v.y0, v.w, 140 - v.y0);
            A.text(g, "Duty Night Training", { x: 120, y: 34, size: 64, role: "arialBold", color: "#ffffff" });
            const bullets = ["Introduction", "Residence life policies", "Scenarios and procedures", "Questions"];
            bullets.forEach((b, i) => {
              A.text(g, "•  " + b, { x: 160, y: 260 + i * 110, size: 54, role: "arial", color: "#222222", reveal: s.k(0, 0, 0.5, A.ease.lin) });
            });
            g.fillStyle = "#1f4e79"; g.fillRect(v.x0, 1030, v.w, v.y1 - 1030);
            A.text(g, "Residential Education  |  Fall Training  |  Slide 2", { x: 120, y: 1042, size: 22, role: "arial", color: "#ffffff" });
            // the message nobody answers
            const inK = s.k(1, 0.6, 1.4, A.ease.out3), outK = s.k(1, 4.2, 5.6);
            const a = inK * (1 - outK);
            if (a > 0) {
              g.save(); g.globalAlpha = a * (1 - drain);
              const x = 1380 + (1 - inK) * 520, y = 820;
              g.fillStyle = "rgba(30,30,30,.92)"; g.beginPath(); g.roundRect(x, y, 470, 150, 22); g.fill();
              A.text(g, "206 · 11:18 pm", { x: x + 28, y: y + 24, size: 24, role: "textMed", color: "#bdbdbd" });
              A.text(g, "can someone come up? it's getting bad in here", { x: x + 28, y: y + 62, size: 28, role: "text", color: "#ffffff", maxWidth: 420, leading: 1.2 });
              g.restore();
            }
            g.globalAlpha = 1;
            if (drain > 0) {
              A.text(g, "Did you see it?", { x: 960, y: 420, size: 150, role: "textMed", align: "center", color: C.ink, reveal: s.k(2, 0.6, 2.2) });
              A.text(g, PROBLEM.replace(", and ", ",\nand "), { x: 960, y: 640, size: 44, align: "center", color: C.grey, maxWidth: 1240, leading: 1.3, reveal: s.k(2, 1.8, 3.6) });
            }
          },
        };
      },
    },

    /* 2. The night: four lanes, one line that stops short. */
    {
      id: "night", title: "The night", enterWith: "wipe",
      beats: [{ dur: 3 }, { dur: 6 }, { dur: 4, hold: 4 }, { dur: 3, hold: 5 }],
      notes: [
        "A new RA's first duty night. Four ways in: you, the duty phone, the door, texts.",
        "A lockout call. A knock about noise in 312. So you go to 312, and you are busy for most of an hour.",
        "At 11:18 a resident in 206 texts. You are in 312. The message never reaches you. You only find out the next morning.",
        "Information arrives late, damaged, or never. That is the job, and nobody practises it.",
      ],
      create(A) {
        return {
          // vertical cut, 1080x1920
          drawPortrait(g, s) {
            A.text(g, "Your first duty night", { x: 80, y: 200, size: 72, role: "textMed", maxWidth: 920, reveal: s.k(0, 0, 1.4) });
            drawLanesV(A, g, s, {
              y0: 440, y1: 1440,
              axisK: s.k(0, 0.4, 2.6),
              evK: (t0, t1) => s.k(1, t0, t1),
              lossK: s.k(2, 0, 2.6, A.ease.out3),
            });
            A.text(g, "Information arrives late, damaged, or never.", { x: 80, y: 1580, size: 60, maxWidth: 920, color: C.ink, reveal: s.k(3, 0, 1.6) });
          },
          draw(g, s) {
            A.text(g, "Your first duty night", { x: 200, y: 110, size: 64, role: "textMed", reveal: s.k(0, 0, 1.4) });
            drawLanes(A, g, s, {
              x0: 330, x1: 1700, y0: 380, gap: 150,
              axisK: s.k(0, 0.4, 2.6),
              evK: (t0, t1) => s.k(1, t0, t1),
              lossK: s.k(2, 0, 2.6, A.ease.out3),
            });
            A.text(g, "Information arrives late, damaged, or never.", { x: 200, y: 970, size: 44, color: C.ink, reveal: s.k(3, 0, 1.6) });
          },
        };
      },
    },

    /* 3. The replay: what you knew at each moment. Drag the line. */
    {
      id: "replay", title: "What you knew", enterWith: "fade",
      beats: [{ dur: 4 }, { dur: 3, hold: 4 }, { dur: 1, hold: 8 }],
      notes: [
        "Night Desk lets you play that night, then replays it. This line is a moment in the night.",
        "At 11:24 you decided to stay in 312. Here is everything you knew when you decided. The text from 206 is not in it. It was on its way.",
        "You can drag the line. The list on the right is always exactly what you knew at that moment, never more. That is the whole idea: judge a decision by what was known then.",
      ],
      create(A) {
        let drag = false, head = null;
        const x0 = 220, x1 = 1150;
        return {
          enter() { head = null; },
          pointer(type, x, y) {
            const hx = tx(head ?? 23 * 60 + 24, x0, x1);
            if (type === "down" && Math.abs(x - hx) < 60 && y > 250 && y < 900) { drag = true; return true; }
            if (type === "move" && drag) head = Math.max(T0, Math.min(T1, T0 + ((x - x0) / (x1 - x0)) * (T1 - T0)));
            if (type === "up") drag = false;
            return false;
          },
          // vertical cut, 1080x1920: the lanes on top, what you knew below; no dragging in a video
          drawPortrait(g, s) {
            const py0 = 360, py1 = 1000;
            A.text(g, "The replay", { x: 80, y: 120, size: 72, role: "textMed", reveal: s.k(0, 0, 1.2) });
            drawLanesV(A, g, s, { y0: py0, y1: py1, axisK: 1, evK: () => 1, lossK: 1, compact: true });
            const now = T0 + (23 * 60 + 24 - T0) * s.k(0, 0.5, 3.5, A.ease.io3);
            const hy = ty(now, py0, py1);
            line(g, 220, hy, 1000, hy, C.ink, 3);
            square(g, 1000, hy, 10, C.ink);
            label(A, g, clock(now), 1000, hy + 16, { align: "right", color: C.ink, size: 32 });
            const cx = 80;
            A.text(g, `What you knew at ${clock(now)}`, { x: cx, y: 1120, size: 48, role: "textMed" });
            let y = 1220;
            for (const e of EVENTS) {
              const known = e.reached && e.at <= now, pending = !e.reached && e.at <= now;
              if (!known && !pending) continue;
              A.text(g, (pending ? "· " : "■ ") + e.what, { x: cx, y, size: 40, color: pending ? C.faint : C.ink, maxWidth: 920 });
              if (pending) label(A, g, "sent " + clock(e.at) + " · not reached you", cx + 30, y + 56, { size: 30, color: C.loss });
              y += pending ? 130 : 80;
            }
            const dk = s.k(1, 0, 1.4);
            if (dk > 0) {
              g.globalAlpha = dk;
              line(g, cx, 1640, cx + 920, 1640, C.rule, 1.5);
              A.text(g, "You decided: stay in 312.", { x: cx, y: 1680, size: 48, role: "textMed", color: C.ink });
              g.globalAlpha = 1;
            }
          },
          draw(g, s) {
            A.text(g, "The replay", { x: 120, y: 90, size: 60, role: "textMed", reveal: s.k(0, 0, 1.2) });
            drawLanes(A, g, s, { x0, x1, y0: 360, gap: 120, axisK: 1, evK: () => 1, lossK: 1, compact: true });
            const auto = T0 + (23 * 60 + 24 - T0) * s.k(0, 0.5, 3.5, A.ease.io3);
            const now = head ?? auto;
            const hx = tx(now, x0, x1);
            line(g, hx, 300, hx, 820, C.ink, 3);
            square(g, hx, 300, 10, C.ink);
            label(A, g, clock(now), hx, 250, { align: "center", color: C.ink, size: 28 });
            // right column: knowledge at `now`
            const cx = 1300;
            A.text(g, `What you knew at ${clock(now)}`, { x: cx, y: 300, size: 36, role: "textMed" });
            let y = 380;
            for (const e of EVENTS) {
              const known = e.reached && e.at <= now;
              const pending = !e.reached && e.at <= now;
              if (!known && !pending) continue;
              A.text(g, (pending ? "· " : "■ ") + e.what, { x: cx, y, size: 28, color: pending ? C.faint : C.ink, maxWidth: 520 });
              if (pending) label(A, g, "sent " + clock(e.at) + " · not reached you", cx + 22, y + 40, { size: 22, color: C.loss });
              y += pending ? 100 : 64;
            }
            const dk = s.k(1, 0, 1.4);
            if (dk > 0 && head == null) {
              g.globalAlpha = dk;
              line(g, cx, 760, cx + 520, 760, C.rule, 1.5);
              A.text(g, "You decided: stay in 312.", { x: cx, y: 790, size: 34, role: "textMed", color: C.ink });
              g.globalAlpha = 1;
            }
            if (s.k(2, 0, 1) > 0) label(A, g, "drag the line", hx + 18, 840, { size: 22, alpha: s.k(2, 0, 1) * (drag ? 0 : 1) });
          },
        };
      },
    },

    /* 4. The kit: one pipeline, two apps. */
    {
      id: "kit", title: "One kit, two apps", enterWith: "push",
      beats: [{ dur: 4 }, { dur: 3 }, { dur: 2, hold: 5 }],
      notes: [
        "Underneath is a small kit called Hindsight. An event log, a lossy channel that delays, damages or drops messages, a ledger of who knew what and when, and the replay you just saw.",
        "Two apps are built on it. Night Desk, the solo duty night. And Dead Air, where two people's only link is sound.",
        "Two folders, one import. The apps share nothing but the kit. That is the Skeleton Crew entry.",
      ],
      create(A) {
        const boxes = ["Event log", "Lossy channel", "Who knew what, when", "Replay"];
        return {
          // vertical cut, 1080x1920: the pipeline runs down the screen
          drawPortrait(g, s) {
            A.text(g, "Hindsight, the kit", { x: 80, y: 160, size: 72, role: "textMed", reveal: s.k(0, 0, 1.2) });
            const bw = 600, bh = 120, x = 240, y0 = 360, step = 180;
            boxes.forEach((b, i) => {
              const k = s.k(0, 0.6 + i * 0.6, 1.3 + i * 0.6, A.ease.out3);
              if (k <= 0) return;
              const y = y0 + i * step + (1 - k) * 30;
              g.globalAlpha = k;
              g.strokeStyle = C.ink; g.lineWidth = 2; g.strokeRect(x, y, bw, bh);
              A.text(g, b, { x: x + bw / 2, y: y + 38, size: 38, align: "center", maxWidth: bw - 40 });
              if (i < 3) line(g, x + bw / 2, y + bh + 8, x + bw / 2, y + step - 8, C.ink, 2);
              g.globalAlpha = 1;
            });
            const apps = [["Night Desk", "A duty night, solo. Calls, knocks and texts."], ["Dead Air", "Two people. The only link is sound."]];
            const top = y0 + 3 * step + bh;
            apps.forEach(([name, what], i) => {
              const k = s.k(1, i * 0.7, 1.4 + i * 0.7, A.ease.out3);
              if (k <= 0) return;
              const ax = i === 0 ? 80 : 580, ay = 1220;
              line(g, 540, top + 10, mix(540, ax + 160, k), mix(top + 10, ay - 20, k), C.faint, 1.5);
              g.globalAlpha = k;
              A.text(g, name, { x: ax, y: ay, size: 56, role: "textMed" });
              A.text(g, what, { x: ax, y: ay + 90, size: 36, color: C.grey, maxWidth: 420, leading: 1.25 });
              g.globalAlpha = 1;
            });
            ["packages/hindsight", "apps/night-desk", "apps/dead-air"].forEach((f, i) => {
              A.text(g, f, { x: 80, y: 1620 + i * 56, size: 34, role: "mono", color: C.grey, reveal: s.k(2, i * 0.3, 1.4 + i * 0.3) });
            });
          },
          draw(g, s) {
            A.text(g, "Hindsight, the kit", { x: 160, y: 110, size: 60, role: "textMed", reveal: s.k(0, 0, 1.2) });
            const bw = 330, gap = 70, y = 330, x0 = (1920 - (bw * 4 + gap * 3)) / 2;
            boxes.forEach((b, i) => {
              const k = s.k(0, 0.6 + i * 0.6, 1.3 + i * 0.6, A.ease.out3);
              if (k <= 0) return;
              const x = x0 + i * (bw + gap);
              g.globalAlpha = k;
              g.strokeStyle = C.ink; g.lineWidth = 2; g.strokeRect(x, y + (1 - k) * 30, bw, 130);
              A.text(g, b, { x: x + bw / 2, y: y + 46 + (1 - k) * 30, size: 30, align: "center", maxWidth: bw - 40 });
              if (i < 3) line(g, x + bw + 8, y + 65, x + bw + gap - 8, y + 65, C.ink, 2);
              g.globalAlpha = 1;
            });
            const apps = [["Night Desk", "A duty night, solo. Calls, knocks and texts."], ["Dead Air", "Two people. The only link is sound."]];
            apps.forEach(([name, what], i) => {
              const k = s.k(1, i * 0.7, 1.4 + i * 0.7, A.ease.out3);
              if (k <= 0) return;
              const x = i === 0 ? 470 : 1050, yy = 640;
              line(g, 960, 470, mix(960, x + 200, k), mix(470, yy, k), C.faint, 1.5);
              g.globalAlpha = k;
              A.text(g, name, { x, y: yy + 10, size: 48, role: "textMed" });
              A.text(g, what, { x, y: yy + 80, size: 30, color: C.grey, maxWidth: 440 });
              g.globalAlpha = 1;
            });
            A.text(g, "packages/hindsight   apps/night-desk   apps/dead-air", { x: 960, y: 930, size: 28, role: "mono", align: "center", color: C.grey, reveal: s.k(2, 0, 1.4) });
          },
        };
      },
    },

    /* 5. Dead Air: a message crossing the room as tones. */
    {
      id: "sound", title: "Only sound", enterWith: "iris",
      beats: [{ dur: 2.5 }, { dur: 7, hold: 3 }, { dur: 2, hold: 6 }],
      notes: [
        "Dead Air. Two devices, Wi-Fi off. No network at all.",
        "One plays the message as two tones, 1200 and 2200 hertz. The other listens through its microphone and decodes it, letter by letter.",
        "Every frame carries a checksum. When a frame is damaged or lost, the replay shows exactly that. (If asked: the modem is tested in code and across two tabs; the two-device test is the next step.)",
      ],
      create(A) {
        const msg = "ON MY WAY";
        return {
          // vertical cut, 1080x1920: one device above the other, the tones travel down
          drawPortrait(g, s) {
            const k0 = s.k(0, 0, 1.6, A.ease.out3), dw = 360, dh = 400, dx = 360;
            [[200, "Booth"], [1240, "Tower"]].forEach(([y, name]) => {
              g.globalAlpha = k0; g.strokeStyle = C.ink; g.lineWidth = 3;
              g.beginPath(); g.roundRect(dx, y, dw, dh, 40); g.stroke();
              A.text(g, name, { x: 540, y: y + 36, size: 40, role: "textMed", align: "center" });
              label(A, g, "Wi-Fi off", 540, y + dh - 70, { align: "center", size: 28 });
              g.globalAlpha = 1;
            });
            const p = s.k(1, 0, 6, A.ease.lin);
            if (p > 0) {
              const ya = 620, yb = 1220, mid = 540, head = mix(ya, yb, Math.min(1, p * 1.3));
              g.save(); g.beginPath(); g.rect(380, ya, 320, head - ya); g.clip();
              g.strokeStyle = C.ink; g.lineWidth = 2.5; g.beginPath();
              let ph = 0;
              for (let y = ya; y <= yb; y += 2) {
                const bit = Math.floor((y - ya) / 46) % 3 === 1 ? 1 : 0;
                ph += bit ? 0.55 : 0.3;
                const x = mid + Math.sin(ph - s.t * 8) * 70;
                y === ya ? g.moveTo(x, y) : g.lineTo(x, y);
              }
              g.stroke(); g.restore();
              label(A, g, "1200 / 2200 Hz", 660, 900, { size: 30, alpha: Math.min(1, p * 3) });
              const shown = Math.floor(msg.length * A.clamp((p - 0.35) / 0.6));
              A.text(g, msg.slice(0, shown), { x: 540, y: 1420, size: 44, role: "mono", align: "center", color: C.ink });
              A.text(g, msg.slice(0, Math.min(msg.length, Math.ceil(p * msg.length * 1.4))), { x: 540, y: 380, size: 44, role: "mono", align: "center", color: C.grey });
            }
            A.text(g, "150 baud · a checksum on every frame · loss shows in the replay", { x: 540, y: 1720, size: 40, align: "center", color: C.grey, maxWidth: 900, leading: 1.3, reveal: s.k(2, 0, 1.4) });
          },
          draw(g, s) {
            const k0 = s.k(0, 0, 1.6, A.ease.out3);
            [[200, "Booth"], [1440, "Tower"]].forEach(([x, name]) => {
              g.globalAlpha = k0; g.strokeStyle = C.ink; g.lineWidth = 3;
              g.beginPath(); g.roundRect(x, 300, 280, 480, 36); g.stroke();
              A.text(g, name, { x: x + 140, y: 330, size: 30, role: "textMed", align: "center" });
              label(A, g, "Wi-Fi off", x + 140, 720, { align: "center", size: 22 });
              g.globalAlpha = 1;
            });
            // the wave: frequency switches per bit, travelling left to right
            const p = s.k(1, 0, 6, A.ease.lin);
            if (p > 0) {
              const xa = 500, xb = 1420, mid = 540, head = mix(xa, xb, Math.min(1, p * 1.3));
              g.save(); g.beginPath(); g.rect(xa, 380, head - xa, 320); g.clip();
              g.strokeStyle = C.ink; g.lineWidth = 2.5; g.beginPath();
              let ph = 0;
              for (let x = xa; x <= xb; x += 2) {
                const bit = Math.floor((x - xa) / 46) % 3 === 1 ? 1 : 0;
                ph += bit ? 0.55 : 0.3;
                const y = mid + Math.sin(ph - s.t * 8) * 70;
                x === xa ? g.moveTo(x, y) : g.lineTo(x, y);
              }
              g.stroke(); g.restore();
              label(A, g, "1200 / 2200 Hz", 960, 330, { align: "center", alpha: Math.min(1, p * 3) });
              const shown = Math.floor(msg.length * A.clamp((p - 0.35) / 0.6));
              A.text(g, msg.slice(0, shown), { x: 1580, y: 520, size: 34, role: "mono", align: "center", color: C.ink });
              A.text(g, msg.slice(0, Math.min(msg.length, Math.ceil(p * msg.length * 1.4))), { x: 340, y: 520, size: 34, role: "mono", align: "center", color: C.grey });
            }
            A.text(g, "150 baud · a checksum on every frame · loss shows in the replay", { x: 960, y: 880, size: 34, align: "center", color: C.grey, reveal: s.k(2, 0, 1.4) });
          },
        };
      },
    },

    /* 6. Built with Kiro: the count, and the hook that refused "done". */
    {
      id: "kiro", title: "Built with Kiro", enterWith: "slam",
      beats: [{ dur: 3.5, hold: 3 }, { dur: 4, hold: 4 }, { dur: 2, hold: 6 }],
      notes: [
        "Built in Kiro from six specs. Every rule that must hold for any input is a property test. One thousand two hundred and seventy-seven tests in all.",
        "Then the moment Kiro surprised me. The agent said it was done. The stop hook ran the tests anyway, and a property failed on one seed out of thousands. The hook would not let it finish until that was fixed.",
        "Specs said what to build. Hooks made sure it was true before anyone called it done.",
      ],
      create(A) {
        return {
          // vertical cut, 1080x1920
          drawPortrait(g, s) {
            const n = Math.round(1277 * s.k(0, 0.2, 2.8, A.ease.out4));
            A.text(g, n.toLocaleString("en-US"), { x: 70, y: 200, size: 240, role: "textMed", color: C.ink });
            A.text(g, "tests · 6 specs · 11 steering files · 5 hooks", { x: 80, y: 500, size: 44, color: C.grey, maxWidth: 920, leading: 1.3, reveal: s.k(0, 1.6, 3.4) });
            const k = s.k(1, 0, 1, A.ease.out3);
            if (k > 0) {
              g.globalAlpha = k;
              g.fillStyle = "#1A1916"; g.fillRect(80, 720, 920, 380);
              A.text(g, "verify-on-stop", { x: 120, y: 760, size: 30, role: "mono", color: "#9d9a92" });
              A.text(g, "✕ property failed · seed 971708861 · cannot finish yet", { x: 120, y: 830, size: 38, role: "mono", color: "#E0836B", maxWidth: 840, leading: 1.3 });
              const fixed = s.k(1, 2.2, 3.2);
              if (fixed > 0) A.text(g, FIXED, { x: 120, y: 1010, size: 38, role: "mono", color: "#DCD8CF", alpha: fixed });
              g.globalAlpha = 1;
            }
            A.text(g, "Kiro wrote the code from specs. Hooks wouldn't let it say done until the tests agreed.", { x: 80, y: 1220, size: 52, color: C.ink, maxWidth: 920, leading: 1.3, reveal: s.k(2, 0, 1.6) });
          },
          draw(g, s) {
            const n = Math.round(1277 * s.k(0, 0.2, 2.8, A.ease.out4));
            A.text(g, n.toLocaleString("en-US"), { x: 160, y: 200, size: 260, role: "textMed", color: C.ink });
            A.text(g, "tests · 6 specs · 11 steering files · 5 hooks", { x: 170, y: 500, size: 40, color: C.grey, reveal: s.k(0, 1.6, 3.4) });
            const k = s.k(1, 0, 1, A.ease.out3);
            if (k > 0) {
              g.globalAlpha = k;
              g.fillStyle = "#1A1916"; g.fillRect(160, 620, 1600, 220);
              A.text(g, "verify-on-stop", { x: 200, y: 650, size: 26, role: "mono", color: "#9d9a92" });
              A.text(g, "✕ property failed · seed 971708861 · cannot finish yet", { x: 200, y: 705, size: 36, role: "mono", color: "#E0836B" });
              const fixed = s.k(1, 2.2, 3.2);
              if (fixed > 0) A.text(g, FIXED, { x: 200, y: 770, size: 36, role: "mono", color: "#DCD8CF", alpha: fixed });
              g.globalAlpha = 1;
            }
            A.text(g, "Kiro wrote the code from specs. Hooks wouldn't let it say done until the tests agreed.", { x: 160, y: 900, size: 38, color: C.ink, maxWidth: 1600, reveal: s.k(2, 0, 1.6) });
          },
        };
      },
    },

    /* 7. The numbers (video shot 7). Only numbers a file in this repository proves. */
    numbersScene(),

    /* 8. End card. */
    {
      id: "end", title: "Try it", enterWith: "fade",
      beats: [{ dur: 2.5, hold: 4 }, { dur: 1.5, hold: 30 }],
      notes: [
        "Practise the night before it happens. Ten minutes, in a browser, nothing to install.",
        "The link is on the screen. Thank you.",
      ],
      create(A) {
        return {
          // vertical cut, 1080x1920
          drawPortrait(g, s) {
            A.text(g, "Practise the night", { x: 80, y: 620, size: 104, role: "textMed", reveal: s.k(0, 0, 1.6) });
            A.text(g, "before it happens.", { x: 80, y: 750, size: 104, role: "textMed", color: C.loss, reveal: s.k(0, 0.6, 2.3) });
            A.text(g, "dead-air-src.vercel.app", { x: 80, y: 1000, size: 52, role: "mono", reveal: s.k(1, 0, 1.2) });
            label(A, g, "Kiroween 2026 · Skeleton Crew", 80, 1760, { size: 30, alpha: s.k(1, 0.4, 1.4) });
          },
          draw(g, s) {
            A.text(g, "Practise the night", { x: 960, y: 330, size: 120, role: "textMed", align: "center", reveal: s.k(0, 0, 1.6) });
            A.text(g, "before it happens.", { x: 960, y: 470, size: 120, role: "textMed", align: "center", color: C.loss, reveal: s.k(0, 0.6, 2.3) });
            A.text(g, "dead-air-src.vercel.app", { x: 960, y: 700, size: 44, role: "mono", align: "center", reveal: s.k(1, 0, 1.2) });
            label(A, g, "Kiroween 2026 · Skeleton Crew", 960, 960, { align: "center", size: 24, alpha: s.k(1, 0.4, 1.4) });
          },
        };
      },
    },
  ];

  return { title: "Hindsight", theme, fontFiles, scenes };
})();
