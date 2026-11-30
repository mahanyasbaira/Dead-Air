/* cinematic-deck runtime. Scenes x beats on a 1920x1080 stage, drawn with Canvas 2D.
   No dependencies. One file, inlined into the deck by scripts/build.mjs.
   Model decoded from a WebGL deck: a scene owns timed beats; "next" advances a beat,
   and only after the last beat moves to the next scene through a named transition. */
(function () {
  "use strict";
  const W = 1920, H = 1080;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = {
    lin: (t) => clamp(t),
    out2: (t) => 1 - (1 - clamp(t)) ** 2,
    out3: (t) => 1 - (1 - clamp(t)) ** 3,
    out4: (t) => 1 - (1 - clamp(t)) ** 4,
    in3: (t) => clamp(t) ** 3,
    io3: (t) => ((t = clamp(t)), t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    outExpo: (t) => ((t = clamp(t)), t === 1 ? 1 : 1 - 2 ** (-10 * t)),
    smooth: (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  };
  // frame-rate independent approach: x += (target - x) * damp(rate, dt)
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- text: canvas type with tracking, wrapping and a word-rise reveal ---------- */
  function font(theme, role, size) {
    const f = theme.fonts[role] || theme.fonts.text;
    return `${f.style || "normal"} ${f.weight} ${size}px ${f.family}`;
  }
  function wrap(g, str, maxWidth) {
    const out = [];
    for (const para of String(str).split("\n")) {
      if (!maxWidth) { out.push(para); continue; }
      let line = "";
      for (const word of para.split(" ")) {
        const test = line ? line + " " + word : word;
        if (g.measureText(test).width > maxWidth && line) { out.push(line); line = word; } else line = test;
      }
      out.push(line);
    }
    return out;
  }
  function makeText(theme) {
    /* text(g, "str", {x, y, size, role, color, align, maxWidth, leading, tracking, reveal, alpha})
       reveal 0..1 lifts words out of a clip box, staggered: the decoded deck's glyph rise. */
    return function text(g, str, o = {}) {
      const size = o.size || 48, leading = o.leading || 1.15, reveal = o.reveal ?? 1;
      g.save();
      g.font = font(theme, o.role || "text", size);
      if ("letterSpacing" in g) g.letterSpacing = (o.tracking || 0) * size + "px";
      g.fillStyle = o.color || theme.ink;
      g.globalAlpha *= o.alpha ?? 1;
      g.textBaseline = "alphabetic";
      const lines = wrap(g, str, o.maxWidth);
      let y = o.y + size * 0.82;
      if (o.valign === "middle") y -= ((lines.length - 1) * size * leading) / 2 + size * 0.36;
      let wordIndex = 0;
      const total = lines.reduce((n, l) => n + l.split(" ").length, 0);
      for (const line of lines) {
        const lw = g.measureText(line).width;
        let x = o.align === "center" ? o.x - lw / 2 : o.align === "right" ? o.x - lw : o.x;
        if (reveal >= 1) g.fillText(line, x, y);
        else if (reveal > 0) {
          g.save();
          g.beginPath(); g.rect(x - size, y - size * 1.05, lw + size * 2, size * 1.35); g.clip();
          for (const word of line.split(" ")) {
            const k = ease.out4(clamp(reveal * 1.6 - (wordIndex / Math.max(1, total)) * 0.6));
            g.globalAlpha = (o.alpha ?? 1) * k;
            g.fillText(word, x, y + (1 - k) * size * 1.1);
            x += g.measureText(word + " ").width;
            wordIndex++;
          }
          g.restore();
        }
        y += size * leading;
      }
      g.restore();
      return lines.length * size * leading;
    };
  }

  /* ---------- sound: tiny synth. Ticks on beats, a breath on transitions. ---------- */
  function makeAudio() {
    let ac = null, master = null, muted = false;
    const unlock = () => {
      if (ac) { if (ac.state === "suspended") ac.resume(); return; }
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      ac = new C({ latencyHint: "interactive" });
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    };
    const tone = (freq, dur, gain = 0.08, type = "sine") => {
      if (!ac || muted) return;
      const t = ac.currentTime, o = ac.createOscillator(), e = ac.createGain();
      o.type = type; o.frequency.value = freq;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(gain, t + 0.008);
      e.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      o.connect(e).connect(master); o.start(t); o.stop(t + dur + 0.05);
    };
    const breath = (dur) => {
      if (!ac || muted) return;
      const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n) ** 2;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain();
      src.buffer = buf; f.type = "bandpass"; f.frequency.value = 700; f.Q.value = 0.7; e.gain.value = 0.05;
      src.connect(f).connect(e).connect(master); src.start();
    };
    return {
      unlock, tone, breath,
      beat: () => tone(880, 0.12, 0.05),
      mute(v) { muted = v ?? !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
      get muted() { return muted; },
    };
  }

  /* ---------- transitions: (g, A, B, p, view) composite two rendered scenes ---------- */
  const transitions = {
    fade: { dur: 0.7, draw(g, A, B, p) { g.drawImage(A, 0, 0); g.globalAlpha = ease.smooth(p); g.drawImage(B, 0, 0); g.globalAlpha = 1; } },
    wipe: { dur: 1.1, draw(g, A, B, p, v, th) {
      const e = ease.io3(p), x = mix(0, A.width, e);
      g.drawImage(A, 0, 0);
      g.save(); g.beginPath(); g.rect(0, 0, x, A.height); g.clip(); g.drawImage(B, 0, 0); g.restore();
      g.fillStyle = th.accent; g.fillRect(x - 2 * v.px, 0, 3 * v.px, A.height);
    } },
    push: { dur: 1.0, draw(g, A, B, p) {
      const e = ease.io3(p), w = A.width;
      g.drawImage(A, -e * w * 0.35, 0); g.globalAlpha = ease.smooth(p * 1.4);
      g.drawImage(B, (1 - e) * w * 0.5, 0); g.globalAlpha = 1;
    } },
    iris: { dur: 1.2, draw(g, A, B, p) {
      const e = ease.io3(p), r = e * Math.hypot(A.width, A.height) * 0.55;
      g.drawImage(A, 0, 0);
      g.save(); g.beginPath(); g.arc(A.width / 2, A.height / 2, r, 0, Math.PI * 2); g.clip(); g.drawImage(B, 0, 0); g.restore();
    } },
    slam: { dur: 0.6, draw(g, A, B, p) {
      const e = ease.outExpo(p), s = mix(1.25, 1, e);
      g.drawImage(A, 0, 0);
      g.save(); g.globalAlpha = clamp(p * 3);
      g.translate(A.width / 2, A.height / 2); g.scale(s, s); g.translate(-A.width / 2, -A.height / 2);
      g.drawImage(B, 0, 0); g.restore();
    } },
    cut: { dur: 0.01, draw(g, A, B) { g.drawImage(B, 0, 0); } },
  };

  /* ---------- the deck ---------- */
  function createDeck({ canvas, scenes, theme, extraTransitions = {} }) {
    const T = { ...transitions, ...extraTransitions };
    const g = canvas.getContext("2d");
    const audio = makeAudio();
    const text = makeText(theme);
    const view = { x0: 0, y0: 0, x1: W, y1: H, w: W, h: H, scale: 1, px: 1 };
    const mouse = { x: W / 2, y: H / 2, down: false };
    const off = [document.createElement("canvas"), document.createElement("canvas")];
    const listeners = {};
    const emit = (name) => (listeners[name] || []).forEach((f) => f());
    let cur = -1, trans = null, auto = false, black = 0, blackT = 0, last = 0, frozen = false;

    const api = { W, H, theme, view, mouse, text, ease, clamp, mix, damp, audio, portrait: false, font: (r, s) => font(theme, r, s) };
    const S = scenes.map((def, i) => {
      const n = def.beats.length;
      const s = {
        t: 0, beat: 0, n, dir: 1, enter: 1, exit: 0, p: new Array(n).fill(0), since: new Array(n).fill(0),
        // seconds into beat i
        at: (i) => s.p[i] * def.beats[i].dur,
        // eased progress of beat i between t0 and t1 seconds of that beat
        k: (i, t0 = 0, t1 = def.beats[i].dur, f = ease.io3) => f(clamp((s.p[i] * def.beats[i].dur - t0) / Math.max(1e-4, t1 - t0))),
      };
      return { def, i, s, inst: null };
    });
    const inst = (sc) => sc.inst || (sc.inst = sc.def.create ? sc.def.create(api) : {});

    function reset(sc, beat = 0, filled = false) {
      const s = sc.s; s.t = 0; s.beat = beat; s.enter = 1; s.exit = 0;
      for (let i = 0; i < s.n; i++) { s.p[i] = filled && i <= beat ? 1 : 0; s.since[i] = filled && i <= beat ? 30 : 0; }
      if (filled && beat >= 0) { s.p[beat] = 0; s.since[beat] = 0; }
      inst(sc).enter && sc.inst.enter(s);
    }
    function step(sc, dt) {
      const s = sc.s, beats = sc.def.beats; s.t += dt;
      const speed = reduced ? 100 : 1;
      for (let i = 0; i < s.n; i++) {
        if (i <= s.beat) s.since[i] += dt * speed;
        else s.since[i] = Math.max(0, s.since[i] - dt * 2.5); // going back plays the beat out in reverse
        const d = beats[i].delay || 0;
        s.p[i] = clamp((s.since[i] - d) / beats[i].dur);
      }
      inst(sc).step && sc.inst.step(s, dt);
    }
    function render(sc, target) {
      const c = target.getContext("2d");
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = sc.def.bg || theme.bg; c.fillRect(0, 0, target.width, target.height);
      if (api.portrait && inst(sc).drawPortrait) {
        // portrait window (the vertical cut): the scene draws on its own 1080x1920 box, centred
        const k = Math.min(target.width / 1080, target.height / 1920);
        c.setTransform(k, 0, 0, k, (target.width - 1080 * k) / 2, (target.height - 1920 * k) / 2);
        sc.inst.drawPortrait(c, sc.s, api);
      } else {
        const k = target.width / view.w;
        c.setTransform(k, 0, 0, k, -view.x0 * k, -view.y0 * k);
        inst(sc).draw && sc.inst.draw(c, sc.s, api);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
    }

    const deck = {
      scenes, audio, get cur() { return cur; }, get auto() { return auto; }, get muted() { return audio.muted; },
      on(name, f) { (listeners[name] = listeners[name] || []).push(f); return deck; },
      info() {
        const sc = S[trans ? trans.to : cur];
        return { scene: sc.def.id, index: sc.i, beat: sc.s.beat, title: sc.def.title, notes: (sc.def.notes || [])[sc.s.beat] || "" };
      },
      advance() {
        if (trans) { trans.speed = 3.5; return; } // impatient presenter: finish the move faster
        const sc = S[cur];
        if (sc.s.beat < sc.s.n - 1) { sc.s.beat++; sc.s.dir = 1; audio.beat(); emit("move"); }
        else if (cur < S.length - 1) deck.go(cur + 1);
      },
      back() {
        if (trans) { trans.speed = 3.5; return; }
        const sc = S[cur]; sc.s.dir = -1;
        if (sc.s.beat > 0) { sc.s.beat--; emit("move"); }
        else if (cur > 0) deck.go(cur - 1, { reverse: true, beat: S[cur - 1].s.n - 1 });
      },
      go(to, { reverse = false, beat = 0 } = {}) {
        if (to === cur || to < 0 || to >= S.length) return;
        const target = S[to];
        reset(target, beat, beat > 0);
        if (reverse) { for (let i = 0; i <= beat; i++) { target.s.p[i] = 1; target.s.since[i] = 30; } }
        if (cur < 0) { cur = to; emit("move"); return; }
        const name = (reverse ? S[cur].def.enterWith : target.def.enterWith) || "fade";
        const tr = T[name] || T.fade;
        trans = { from: cur, to, tr, t: 0, p: 0, dur: reduced ? 0.2 : tr.dur * (reverse ? 0.55 : 1), speed: 1, reverse };
        audio.breath(trans.dur);
        emit("move");
      },
      jump(id, beat = 0) {
        const i = typeof id === "number" ? id : S.findIndex((x) => x.def.id === id);
        if (i < 0) return;
        trans = null;
        reset(S[i], beat, true);
        for (let b = 0; b < beat; b++) { S[i].s.p[b] = 1; S[i].s.since[b] = 30; }
        cur = i; emit("move");
      },
      setAuto(v) { auto = v; emit("auto"); },
      toggleBlack() { black = black ? 0 : 1; },
      mute(v) { const m = audio.mute(v); emit("mute"); return m; },
      thumbnail(i, w = 480) {
        // the scene at its last beat, fully played: used by the overview grid
        const c = document.createElement("canvas"); c.width = w; c.height = Math.round((w * view.h) / view.w);
        const sc = S[i], keep = JSON.stringify([sc.s.beat, sc.s.p, sc.s.since]);
        reset(sc, sc.s.n - 1, true); for (let b = 0; b < sc.s.n; b++) { sc.s.p[b] = 1; sc.s.since[b] = 30; }
        render(sc, c);
        const [b, p, si] = JSON.parse(keep); sc.s.beat = b; sc.s.p = p; sc.s.since = si;
        return c;
      },
      /* deterministic frames for screenshots and tests: deck.seek("night", 2, 1.5) */
      seek(id, beat, t) {
        frozen = true; deck.jump(id, beat);
        const sc = S[cur], d = sc.def.beats[beat];
        sc.s.since[beat] = (d.delay || 0) + Math.min(t, d.dur);
        // scene clock as if every earlier beat had played its full length and hold: same t, same frame
        sc.s.t = t;
        for (let b = 0; b < beat; b++) { const e = sc.def.beats[b]; sc.s.t += (e.delay || 0) + e.dur + (e.hold ?? 3); }
        for (let i = 0; i < sc.s.n; i++) sc.s.p[i] = clamp((sc.s.since[i] - (sc.def.beats[i].delay || 0)) / sc.def.beats[i].dur);
        draw();
      },
      resize,
    };

    function resize() {
      const cw = Math.max(2, canvas.clientWidth || innerWidth || 0), ch = Math.max(2, canvas.clientHeight || innerHeight || 0);
      let dpr = Math.min(devicePixelRatio || 1, 2);
      let pw = cw * dpr, ph = ch * dpr;
      const cap = Math.min(1, Math.sqrt((2560 * 1600) / (pw * ph))); // pixel budget, as in the decoded deck
      pw = Math.round(pw * cap); ph = Math.round(ph * cap);
      canvas.width = pw; canvas.height = ph;
      // fit the 1920x1080 design box inside the window; extra room extends the stage (no letterbox bars)
      const s = Math.min(cw / W, ch / H);
      view.scale = s; view.w = cw / s; view.h = ch / s;
      view.x0 = (W - view.w) / 2; view.y0 = (H - view.h) / 2; view.x1 = view.x0 + view.w; view.y1 = view.y0 + view.h;
      view.px = view.w / pw; // one device pixel in stage units
      api.portrait = ch > cw; // scenes may offer drawPortrait for tall windows
      for (const o of off) { o.width = pw; o.height = ph; }
      S.forEach((sc) => sc.inst && sc.inst.resize && sc.inst.resize(view));
    }

    function draw() {
      if (cur < 0 || canvas.width < 2 || canvas.height < 2) return;
      if (trans) {
        const a = S[trans.reverse ? trans.to : trans.from], b = S[trans.reverse ? trans.from : trans.to];
        render(a, off[0]); render(b, off[1]);
        g.setTransform(1, 0, 0, 1, 0, 0);
        trans.tr.draw(g, off[0], off[1], trans.reverse ? 1 - trans.p : trans.p, view, theme);
      } else {
        render(S[cur], off[0]);
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(off[0], 0, 0);
      }
      if (blackT > 0.001) { g.fillStyle = `rgba(0,0,0,${blackT})`; g.fillRect(0, 0, canvas.width, canvas.height); }
    }

    function frame(now) {
      requestAnimationFrame(frame);
      if (frozen) return;
      if (canvas.clientWidth && Math.round(canvas.clientWidth / view.scale) !== Math.round(view.w)) resize(); // pane shown or resized without an event
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      blackT += (black - blackT) * damp(8, dt);
      if (trans) {
        trans.t += dt * trans.speed; trans.p = clamp(trans.t / trans.dur);
        step(S[trans.from], dt); step(S[trans.to], dt);
        if (trans.p >= 1) { cur = trans.to; trans = null; emit("move"); }
      } else if (cur >= 0) {
        const sc = S[cur]; step(sc, dt);
        if (auto) {
          const b = sc.def.beats[sc.s.beat];
          if (sc.s.since[sc.s.beat] > (b.delay || 0) + b.dur + (b.hold ?? 3)) {
            if (cur === S.length - 1 && sc.s.beat === sc.s.n - 1) deck.setAuto(false); else deck.advance();
          }
        }
      }
      draw();
    }

    /* pointer: click advances, swipe moves, right-click goes back; scenes may claim the pointer */
    const toStage = (e) => {
      const r = canvas.getBoundingClientRect();
      return [view.x0 + ((e.clientX - r.left) / r.width) * view.w, view.y0 + ((e.clientY - r.top) / r.height) * view.h];
    };
    let downX = 0, downY = 0, downT = 0, claimed = false;
    const sceneInst = () => (cur >= 0 && !trans ? inst(S[cur]) : null);
    addEventListener("pointermove", (e) => {
      const [x, y] = toStage(e); mouse.x = x; mouse.y = y;
      const si = sceneInst(); si && si.pointer && si.pointer("move", x, y, S[cur].s);
    });
    canvas.addEventListener("pointerdown", (e) => {
      audio.unlock();
      const [x, y] = toStage(e); mouse.down = true; downX = e.clientX; downY = e.clientY; downT = performance.now();
      const si = sceneInst(); claimed = !!(si && si.pointer && si.pointer("down", x, y, S[cur].s));
      if (claimed) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointerup", (e) => {
      const [x, y] = toStage(e); mouse.down = false;
      const si = sceneInst(); si && si.pointer && si.pointer("up", x, y, S[cur].s);
      if (claimed) { claimed = false; return; }
      const dx = e.clientX - downX, dy = e.clientY - downY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? deck.advance() : deck.back();
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && performance.now() - downT < 600 && e.button === 0) deck.advance();
    });
    canvas.addEventListener("contextmenu", (e) => { e.preventDefault(); deck.back(); });

    deck.start = async (id, beat = 0) => {
      // canvas text does not trigger a font load, so load every theme face before the first frame
      if (document.fonts && document.fonts.load) await Promise.all(Object.keys(theme.fonts).map((r) => document.fonts.load(font(theme, r, 48)).catch(() => {})));
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      resize(); addEventListener("resize", resize);
      const i = Math.max(0, S.findIndex((x) => x.def.id === id));
      deck.jump(i, beat);
      last = performance.now(); requestAnimationFrame(frame);
    };
    return deck;
  }

  /* ---------- presenter chrome: notes, popout notes, overview, help, toast, hash, idle cursor ---------- */
  function presenter(deck, ui) {
    const el = (cls, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; return d; };
    let notes = null, over = null, help = null, pop = null, started = 0;
    const clock = () => {
      if (!started) return "0:00";
      const s = Math.floor((performance.now() - started) / 1000);
      return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    };
    const toast = (msg) => { const t = el("toast", msg); ui.append(t); setTimeout(() => (t.style.opacity = 0), 1300); setTimeout(() => t.remove(), 1800); };
    function refresh() {
      const info = deck.info(), sc = deck.scenes[info.index];
      const meta = `${clock()}<br>${info.index + 1} / ${deck.scenes.length} · ${info.beat + 1} / ${sc.beats.length}`;
      if (notes) { notes.querySelector("p").textContent = info.notes; notes.querySelector(".meta").innerHTML = meta; }
      if (pop && !pop.closed) {
        const d = pop.document;
        d.getElementById("s").textContent = sc.title; d.getElementById("n").textContent = info.notes; d.getElementById("m").innerHTML = meta;
        const next = (sc.notes || [])[info.beat + 1] || (deck.scenes[info.index + 1] ? "Next: " + deck.scenes[info.index + 1].title : "End");
        d.getElementById("x").textContent = next;
      }
    }
    deck.on("move", () => {
      started = started || performance.now(); refresh();
      const i = deck.info();
      try { history.replaceState(null, "", "#" + i.scene + (i.beat ? "-" + (i.beat + 1) : "")); } catch {}
    });
    setInterval(refresh, 1000);
    const toggleNotes = () => { if (notes) { notes.remove(); notes = null; } else { notes = el("notes", "<p></p><div class=meta></div>"); ui.append(notes); refresh(); } };
    const popout = () => {
      try {
        pop = open("", "deck-notes", "width=900,height=600"); if (!pop) throw 0;
        pop.document.title = "Speaker notes";
        pop.document.body.innerHTML = "<style>body{margin:0;background:#101218;color:#f2f4f8;font:28px/1.45 system-ui;padding:40px;display:grid;gap:24px}#n{white-space:pre-line}#m,#s,#x{color:#a4abb8;font-size:20px;font-variant-numeric:tabular-nums}#x{border-top:1px solid #333;padding-top:16px}</style><div id=s></div><div id=n></div><div id=m></div><div id=x></div>";
        pop.document.onkeydown = key; refresh();
      } catch { notes || toggleNotes(); }
    };
    const toggleOver = () => {
      if (over) { over.remove(); over = null; return; }
      over = el("over");
      deck.scenes.forEach((sc, i) => {
        const b = document.createElement("button");
        b.innerHTML = `<div class=th></div><span>${i + 1}. ${sc.title}</span>`;
        b.querySelector(".th").append(deck.thumbnail(i));
        b.setAttribute("aria-current", deck.info().index === i);
        b.onclick = () => { toggleOver(); deck.jump(i); };
        over.append(b);
      });
      ui.append(over); over.querySelector("[aria-current=true]")?.focus();
    };
    const toggleHelp = () => {
      if (help) { help.remove(); help = null; return; }
      help = el("help", [["Next", "→ space click"], ["Back", "← right-click"], ["Full screen", "F"], ["Play by itself", "A"], ["Sound", "M"], ["Speaker notes", "N"], ["Notes window", "P"], ["All slides", "O"], ["Black screen", "B or ."], ["First / last", "Home / End"]].map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join(""));
      ui.append(help);
    };
    function key(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key; deck.audio.unlock();
      if (over && !["Escape", "o", "O"].includes(k)) return;
      if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(k)) { e.preventDefault(); e.repeat || deck.advance(); }
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); e.repeat || deck.back(); }
      else if (k === "Home") deck.jump(0);
      else if (k === "End") deck.jump(deck.scenes.length - 1);
      else if (k === "f" || k === "F") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
      else if (k === "a" || k === "A") { deck.setAuto(!deck.auto); toast(deck.auto ? "Playing by itself" : "Manual"); }
      else if (k === "m" || k === "M") toast(deck.mute() ? "Sound off" : "Sound on");
      else if (k === "n" || k === "N") toggleNotes();
      else if (k === "p" || k === "P") popout();
      else if (k === "o" || k === "O") toggleOver();
      else if (k === "?" || k === "h" || k === "H") toggleHelp();
      else if (k === "." || k === "b" || k === "B") deck.toggleBlack();
      else if (k === "Escape") { over && toggleOver(); help && toggleHelp(); }
    }
    addEventListener("keydown", key);
    let idle;
    const wake = () => { document.body.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add("idle"), 2200); };
    addEventListener("pointermove", wake); wake();
    addEventListener("hashchange", () => {
      const m = /^#([a-z0-9-]+?)(?:-(\d+))?$/.exec(location.hash); if (!m) return;
      const i = deck.info(); if (m[1] !== i.scene || (m[2] ? +m[2] - 1 : 0) !== i.beat) deck.jump(m[1], m[2] ? +m[2] - 1 : 0);
    });
  }

  async function boot({ scenes, theme, transitions: extra }) {
    const canvas = document.getElementById("stage"), ui = document.getElementById("ui");
    const deck = createDeck({ canvas, scenes, theme, extraTransitions: extra });
    window.__deck = deck;
    const m = /^#([a-z0-9-]+?)(?:-(\d+))?$/.exec(location.hash || "");
    const id = m && scenes.some((s) => s.id === m[1]) ? m[1] : scenes[0].id;
    await deck.start(id, m && m[2] ? +m[2] - 1 : 0);
    presenter(deck, ui);
    // ?seek=scene,beat,seconds renders one frozen frame: stills, thumbnails, visual tests
    const seek = new URLSearchParams(location.search).get("seek");
    if (seek) { const [sid, b, t] = seek.split(","); deck.seek(sid, +b || 0, t === undefined || t === "" || isNaN(+t) ? 99 : +t); }
    window.ready = true;
    return deck;
  }

  window.CinematicDeck = { boot, createDeck, ease, clamp, mix, damp };
})();
