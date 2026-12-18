// Closing slide (#egress):
//   Phase 1 — One-time seamless ENTRY INTRO (0 -> 5.6s): plays ONCE when entering #egress, never repeats.
//             Brings in CAREER GROWTH, the corner viewfinder brackets, cloud traces, and all sponsors/partners/Alf,
//             gliding straight into the exact opening frame of the infinite loop with zero cut.
//   Phase 2 — Mathematically seamless 28.0s INFINITE LOOP (pose(28.0) === pose(0.0)):
//             Drives one unified GPU 3D camera (.eg-cam) across both upper reel scenes AND the real lower
//             sponsor/partner wall (.eg-lower), including a 6.0s 3-beat macro 3D zoom/pan right across GOLD
//             (aws, Tutorials Dojo, Elevate), SILVER (Verve), IN-KIND (Orunavi), and Community & Media Partners.
//             All canvas oscillators use integer harmonics of LOOP_MS so even the sky glow & packets loop seamlessly.
// Rests calmly on the wide flat photo-op frame under prefers-reduced-motion: reduce.
window.Egress = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const INTRO_MS = 5600;
  const LOOP_MS = 28000;
  const TAU = Math.PI * 2;
  const KWORDS = ['Learn.', 'Build.', 'Deploy.', 'Grow.'];
  const PACKET_COLORS = ['#38E6FF', '#C77DFF', '#FFC857', '#F4ECFF'];

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { const u = clamp(t); return u * u * (3 - 2 * u); };
  const smoother = t => { const u = clamp(t); return u * u * u * (u * (u * 6 - 15) + 10); };
  const easeOut = t => 1 - (1 - clamp(t)) ** 3;
  const easeInOut = t => { const u = clamp(t); return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2; };

  // Shot ranges inside the 28.0s seamless loop:
  // Wide hero wraps across [25400..28000] + [0..4000] = 6.6s continuous flat photo-op hold!
  const SHOTS = [
    [0, 4000, 5],      // Wide hero photo-op hold (start of seamless cycle)
    [4000, 7000, 0],   // Macro close-up glide across giant CAREER GROWTH
    [7000, 10200, 1],  // Low-angle look-up monolith: AWS SBG PUP + smile arc
    [10200, 13600, 2], // Angled 3D floating console screen with glare sweep
    [13600, 16600, 3], // Kinetic whip-cuts: Learn. / Build. / Deploy. / Grow.
    [16600, 22600, 6], // ⭐ Hero 6.0s 3-beat macro 3D zoom/pan across REAL Sponsors & Community Partners!
    [22600, 25400, 4], // Reverse pull-back gratitude: Thank you for unwrapping the future.
    [25400, 28000, 5], // Wide hero photo-op return (matches tLoop=0 identically!)
  ];

  let sec = null, cv = null, g = null, raf = 0, phase = 'idle', t0 = 0, W = 1920, H = 1080;
  let lastShot = -1, lastKw = -1;
  let progFill = null, shotEls = [], kwEls = [], smilePath = null, camEl = null, lowerEl = null, alfEl = null;
  let routes = [], packets = [], nodes = [], sparks = [], poolSprites = [];
  // Measured unscaled centers relative to stage center (960, 540)
  let anchors = {
    gold: { dx: 290, dy: -85 },
    rightTier: { dx: -390, dy: -85 },
    partners: { dx: 0, dy: -265 },
  };

  function makePoolSprite(col) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const b = c.getContext('2d');
    const gr = b.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = gr;
    b.fillRect(0, 0, 128, 128);
    return c;
  }

  function buildScene() {
    poolSprites = [
      makePoolSprite('rgba(123, 44, 191, 0.34)'),
      makePoolSprite('rgba(56, 230, 255, 0.16)'),
      makePoolSprite('rgba(255, 168, 38, 0.12)'),
    ];
    routes = [
      [[0, 180], [220, 180], [270, 230], [270, 420], [420, 420]],
      [[0, 360], [140, 360], [140, 580], [320, 580]],
      [[1920, 170], [1690, 170], [1640, 220], [1640, 410], [1490, 410]],
      [[1920, 390], [1760, 390], [1760, 610], [1590, 610]],
      [[160, 0], [160, 120], [360, 120], [400, 160], [560, 160]],
      [[1760, 0], [1760, 110], [1560, 110], [1520, 150], [1360, 150]],
      [[0, 820], [240, 820], [290, 770], [290, 690]],
      [[1920, 800], [1680, 800], [1630, 750], [1630, 680]],
    ];
    nodes = [];
    const seen = new Set();
    for (const r of routes) {
      for (let k = 0; k < r.length; k++) {
        if (k === 0 || k === r.length - 1 || k === 2) {
          const [x, y] = r[k];
          const key = `${x},${y}`;
          if (!seen.has(key) && x > 20 && x < 1900 && y > 20 && y < 1060) {
            seen.add(key);
            nodes.push({ x, y, ph: x * 0.01 + y * 0.02, big: k === r.length - 1 });
          }
        }
      }
    }
    // Integer laps per 28s loop => exact seamless continuity!
    packets = routes.map((_, idx) => ({
      route: idx,
      u0: (idx * 0.17) % 1,
      laps: idx % 3 === 0 ? 3 : 2,
      color: PACKET_COLORS[idx % PACKET_COLORS.length],
    }));
    sparks = Array.from({ length: 42 }, (_, idx) => ({
      x: 40 + ((idx * 179) % 1840),
      y: 30 + ((idx * 103) % 980),
      s: idx % 5 === 0 ? 5 : 3,
      ph: idx * 0.77,
      harm: 2 + (idx % 4), // integer cycles per LOOP_MS
      col: idx % 7 === 0 ? '255,200,87' : idx % 3 === 0 ? '56,230,255' : '224,170,255',
    }));
  }

  function measureAnchors() {
    if (!sec || !camEl) return;
    const prev = camEl.style.transform;
    const prevSec = sec.className;
    camEl.style.transform = 'none';
    const sr = sec.getBoundingClientRect();
    const sx = sr.width ? W / sr.width : 1;
    const sy = sr.height ? H / sr.height : 1;
    const offsetOf = sel => {
      const el = sec.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width) return null;
      const cx = (r.left - sr.left + r.width / 2) * sx;
      const cy = (r.top - sr.top + r.height / 2) * sy;
      return { dx: W / 2 - cx, dy: H / 2 - cy };
    };
    const gA = offsetOf('.t-gold');
    const sA = offsetOf('.t-silver');
    const iA = offsetOf('.t-inkind');
    const pA = offsetOf('.pt-strip');
    if (gA) anchors.gold = { dx: gA.dx, dy: gA.dy + 6 };
    if (sA && iA) anchors.rightTier = { dx: (sA.dx + iA.dx) / 2, dy: (sA.dy + iA.dy) / 2 + 6 };
    if (pA) anchors.partners = pA;
    camEl.style.transform = prev;
    if (sec.className !== prevSec) sec.className = prevSec;
    if (typeof Ribbons !== 'undefined') Ribbons.measure(sec);
  }

  function routePoint(r, u) {
    let total = 0;
    const lens = [];
    for (let k = 1; k < r.length; k++) {
      const l = Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1]);
      lens.push(l); total += l;
    }
    let d = clamp(u) * total;
    for (let k = 0; k < lens.length; k++) {
      if (d <= lens[k] || k === lens.length - 1) {
        const t = lens[k] ? d / lens[k] : 0;
        return [r[k][0] + (r[k + 1][0] - r[k][0]) * t, r[k][1] + (r[k + 1][1] - r[k][1]) * t];
      }
      d -= lens[k];
    }
    return r[0];
  }

  const fmtCam = (tx, ty, rx, ry, rz, sc) =>
    `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  // Smooth C1 camera pose across the entire 28.0s loop; exact identity at tLoop=0 and tLoop=28000!
  function loopCamera(shot, p, kw, ms) {
    if (shot === 5) {
      // Wide flat hero photo-op hold with whisper-subtle breath that equals 1.000 at ms=0 & ms=28000
      const breath = ms < 4000 ? Math.sin(clamp(ms / 4000) * Math.PI) : Math.sin(clamp((ms - 25400) / 2600) * Math.PI);
      return fmtCam(0, -breath * 4, 0, 0, 0, 1 + breath * 0.012);
    }
    if (shot === 0) {
      // Macro close-up glide across giant CAREER / GROWTH letterforms
      const u = smoother(p);
      return fmtCam(lerp(420, -340, u), lerp(85, -30, u), lerp(12, -4, u), lerp(-14, 10, u), lerp(-3.5, 1.5, u), lerp(2.42, 2.04, u));
    }
    if (shot === 1) {
      // Dramatic low-angle look-up at towering AWS SBG PUP monolith
      const u = easeOut(p);
      return fmtCam(0, lerp(185, 36, u), lerp(36, 14, u), lerp(-10, 5, u), lerp(-2, 0, u), lerp(1.52, 1.18, u));
    }
    if (shot === 2) {
      // Angled 3D floating console screen drifting in space
      const u = smoother(p);
      return fmtCam(lerp(-85, 55, u), lerp(22, -16, u), lerp(16, 6, u), lerp(-24, 18, u), lerp(-2.5, 1.5, u), lerp(1.06, 1.14, u));
    }
    if (shot === 3) {
      // Kinetic whip-cuts: Learn. / Build. / Deploy. / Grow.
      const poses = [
        [0, 0, 9, -8, -2.5, 1.24],
        [36, -14, -7, 11, 2.5, 1.38],
        [-28, 10, 13, -10, -1.8, 1.52],
        [0, 0, 0, 0, 0, 1.14],
      ];
      const base = poses[kw] || poses[0];
      const subP = (p * KWORDS.length) % 1;
      return fmtCam(base[0], base[1], base[2], base[3], base[4], base[5] + easeOut(subP) * 0.14);
    }
    if (shot === 6) {
      // ⭐ HERO 6.0s SPONSOR & PARTNER MACRO CAMERA FLY-BY (matched to exact measured centers so zero logos clip!)
      // 0.00 -> 0.42: Dive into GOLD (aws, Tutorials Dojo, Elevate) — tilted 3D macro hero
      // 0.42 -> 0.72: Smooth dolly pan across SILVER (Verve) & IN-KIND (Orunavi)
      // 0.72 -> 1.00: Tilt down & pull back to frame all 4 Community & Media Partners cleanly
      const gX = anchors.gold.dx, gY = anchors.gold.dy;
      const rX = anchors.rightTier.dx, rY = anchors.rightTier.dy;
      const pX = anchors.partners.dx, pY = anchors.partners.dy;
      if (p < 0.42) {
        const u = smoother(p / 0.42);
        const sc = lerp(1.28, 1.66, smooth(Math.min(1, u * 1.4)));
        const tx = gX * sc + lerp(28, -22, u);
        const ty = gY * sc + lerp(-12, 0, u);
        return fmtCam(tx, ty, lerp(11, 5.5, u), lerp(10, -4.5, u), lerp(-1.2, 0.4, u), sc);
      }
      if (p < 0.72) {
        const u = easeInOut((p - 0.42) / 0.30);
        const sc = lerp(1.66, 1.60, u);
        const tx = lerp(gX * 1.66 - 22, rX * 1.60, u);
        const ty = lerp(gY * 1.66, rY * 1.60, u);
        return fmtCam(tx, ty, lerp(5.5, 8.5, u), lerp(-4.5, -10, u), lerp(0.4, 0.9, u), sc);
      }
      const u = easeInOut((p - 0.72) / 0.28);
      const sc = lerp(1.60, 1.24, u);
      const tx = lerp(rX * 1.60, pX * 1.24, u);
      const ty = lerp(rY * 1.60, pY * 1.24, u);
      return fmtCam(tx, ty, lerp(8.5, 4, u), lerp(-10, 0, u), lerp(0.9, 0, u), sc);
    }
    // Shot 4: Reverse-angle pull-back across "Thank you for unwrapping the future."
    const u = easeOut(p);
    return fmtCam(lerp(85, 0, u), lerp(-32, 0, u), lerp(-13, 0, u), lerp(17, 0, u), lerp(1.8, 0, u), lerp(1.24, 1.0, u));
  }

  function applyLoopState(ms, staticOnly = false) {
    let shot = 5, start = 0, end = 4000;
    for (const [a, b, idx] of SHOTS) {
      if (ms >= a && ms < b) { shot = idx; start = a; end = b; break; }
    }
    const p = clamp((ms - start) / (end - start));
    const kw = shot === 3 ? Math.min(KWORDS.length - 1, Math.floor(p * KWORDS.length)) : 0;

    if (shot !== lastShot) {
      lastShot = shot;
      if (sec) {
        sec.dataset.egShot = String(shot);
        sec.dataset.egPhase = staticOnly ? 'static' : 'loop';
        sec.classList.toggle('eg-wide', shot === 5);
        sec.classList.toggle('eg-sponsor-zoom', shot === 6);
        sec.classList.toggle('eg-reel-on', shot !== 5 && shot !== 6);
        sec.classList.toggle('eg-looping', !staticOnly);
      }
      shotEls.forEach((el, k) => {
        // Keep wide hero lockup (.s5) visible ONLY during Shot 5; sponsors stay inside .eg-lower (visible on Shot 5 & 6!)
        el.classList.toggle('is-on', k === shot);
      });
      if (shot === 1 && smilePath) {
        smilePath.classList.remove('draw');
        void smilePath.getBoundingClientRect();
        smilePath.classList.add('draw');
      }
    }
    if (shot === 3 && kw !== lastKw) {
      lastKw = kw;
      kwEls.forEach((el, k) => el.classList.toggle('is-on', k === kw));
    } else if (shot !== 3) {
      lastKw = -1;
    }

    if (camEl) {
      camEl.style.transform = staticOnly
        ? 'translate3d(0px, 0px, 0) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(1)'
        : loopCamera(shot, p, kw, ms);
    }
    if (progFill) progFill.style.transform = `scaleX(${(ms / LOOP_MS).toFixed(4)})`;
    drawCanvas(ms, shot, staticOnly, LOOP_MS);
    if (typeof Ribbons !== 'undefined' && sec) {
      const phi = ((ms % LOOP_MS) / LOOP_MS) * TAU;
      Ribbons.syncEgress(sec, { phi, introP: 1, staticOnly, isSponsor: shot === 6 });
    }
  }

  // One-time seamless entry intro (0 -> 5.6s): lands smoothly at loopCamera(5, 0, 0, 0) = exact flat identity!
  function applyIntroState(ms) {
    const u = smoother(ms / INTRO_MS);
    const camU = easeOut(clamp(ms / 3400));
    if (sec) {
      sec.dataset.egPhase = 'intro';
      sec.dataset.egShot = 'intro';
      sec.classList.add('eg-wide', 'eg-intro-on');
      sec.classList.remove('eg-reel-on', 'eg-sponsor-zoom', 'eg-looping');
    }
    shotEls.forEach((el, k) => el.classList.toggle('is-on', k === 5));
    if (camEl) {
      const sc = lerp(1.22, 1.0, camU);
      const rx = lerp(9, 0, camU);
      const ty = lerp(-34, 0, camU);
      camEl.style.transform = fmtCam(0, ty, rx, 0, 0, sc);
    }
    if (lowerEl) {
      const lu = smoother(clamp((ms - 1200) / 1800));
      lowerEl.style.opacity = lu.toFixed(3);
      lowerEl.style.transform = `translateY(${((1 - lu) * 36).toFixed(1)}px)`;
    }
    if (alfEl) {
      const au = smoother(clamp((ms - 1800) / 1400));
      alfEl.style.opacity = au.toFixed(3);
      alfEl.style.transform = `translateY(${((1 - au) * 44).toFixed(1)}px)`;
    }
    if (progFill) progFill.style.transform = `scaleX(0)`;
    drawCanvas(ms, 5, false, LOOP_MS, clamp(u * 1.4));
    if (typeof Ribbons !== 'undefined' && sec) {
      const phi = ((ms % LOOP_MS) / LOOP_MS) * TAU;
      const introP = easeOut(clamp((ms - 900) / 2600));
      Ribbons.syncEgress(sec, { phi, introP, staticOnly: false, isSponsor: false });
    }
  }

  function clearIntroInlineStyles() {
    if (lowerEl) { lowerEl.style.opacity = ''; lowerEl.style.transform = ''; }
    if (alfEl) { alfEl.style.opacity = ''; alfEl.style.transform = ''; }
    if (sec) sec.classList.remove('eg-intro-on');
  }

  function drawCanvas(ms, shot, staticOnly = false, period = LOOP_MS, introFade = 1) {
    if (!g) return;
    g.clearRect(0, 0, W, H);
    const phi = ((ms % period) / period) * TAU; // exact 0 -> 2π periodic phase for seamless looping!
    const isWide = shot === 5;
    const isSponsor = shot === 6;

    // 1. Pre-baked breathing aurora pools (integer harmonic motion -> exact loop match!)
    const ox = Math.sin(phi) * (isWide ? 60 : 120);
    const oy = Math.cos(phi * 2) * (isWide ? 22 : 42);
    g.globalAlpha = introFade;
    const pools = isSponsor
      ? [
          [poolSprites[2], 680 + ox * 0.6, 560 + oy * 0.5, 760], // warm gold glow behind GOLD tier zoom!
          [poolSprites[0], 1320 - ox * 0.5, 480, 680],
          [poolSprites[1], 960, 740, 600],
        ]
      : isWide
        ? [
            [poolSprites[0], 540 + ox, 250 + oy, 560],
            [poolSprites[1], 1380 - ox, 240 - oy, 500],
            [poolSprites[2], 960, 320, 440],
          ]
        : [
            [poolSprites[0], 620 + ox, 460 + oy, 760],
            [poolSprites[1], 1320 - ox, 420 - oy, 680],
            [poolSprites[2], 960 + ox * 0.4, 580, 620],
          ];
    for (const [spr, x, y, rad] of pools) {
      if (spr) g.drawImage(spr, x - rad, y - rad, rad * 2, rad * 2);
    }

    // 2. Orthogonal AWS cloud-architecture traces
    g.lineWidth = isWide ? 1.5 : 2.1;
    g.strokeStyle = isWide ? 'rgba(224, 170, 255, 0.17)' : 'rgba(224, 170, 255, 0.25)';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const r of routes) {
      g.beginPath();
      g.moveTo(r[0][0], r[0][1]);
      for (let k = 1; k < r.length; k++) g.lineTo(r[k][0], r[k][1]);
      g.stroke();
    }

    // 3. Node junctions (periodic pulse)
    for (const n of nodes) {
      const pulse = staticOnly ? 0.58 : 0.40 + 0.50 * Math.sin(phi * 4 + n.ph);
      g.globalAlpha = pulse * introFade;
      g.fillStyle = n.big ? '#38E6FF' : '#E0AAFF';
      const sz = n.big ? (isWide ? 7 : 10) : (isWide ? 4 : 6);
      g.fillRect(n.x - sz / 2, n.y - sz / 2, sz, sz);
    }

    // 4. Traveling glowing packets (integer laps per LOOP_MS)
    if (!staticOnly) {
      const frac = (ms % period) / period;
      for (const pk of packets) {
        const u = (pk.u0 + frac * pk.laps) % 1;
        const [px, py] = routePoint(routes[pk.route], u);
        g.globalAlpha = 0.28 * introFade;
        g.fillStyle = pk.color;
        g.fillRect(px - 11, py - 11, 22, 22);
        g.globalAlpha = 0.96 * introFade;
        g.fillRect(px - 4, py - 4, 8, 8);
      }
    }

    // 5. Periodic micro-pixel sparks
    for (const sp of sparks) {
      if (isWide && sp.y > 460) continue;
      const a = staticOnly ? 0.3 : Math.max(0, 0.16 + 0.55 * Math.sin(phi * sp.harm + sp.ph));
      g.globalAlpha = a * introFade;
      g.fillStyle = `rgb(${sp.col})`;
      g.fillRect(sp.x, sp.y, sp.s, sp.s);
    }

    // 6. Subtle horizontal anamorphic seam streak on shot transitions + one-time intro->loop handoff sweep
    if (!staticOnly && phase === 'intro' && ms >= 4700 && ms <= INTRO_MS) {
      const u = (ms - 4700) / (INTRO_MS - 4700);
      const y = lerp(740, 260, easeInOut(u));
      g.globalAlpha = Math.sin(u * Math.PI) * 0.52;
      const gr = g.createLinearGradient(0, y, W, y);
      gr.addColorStop(0, 'rgba(56,230,255,0)');
      gr.addColorStop(0.32, 'rgba(56,230,255,0.68)');
      gr.addColorStop(0.5, 'rgba(255,200,87,0.92)');
      gr.addColorStop(0.68, 'rgba(224,170,255,0.72)');
      gr.addColorStop(1, 'rgba(224,170,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, y - 5, W, 10);
    }
    if (!staticOnly && phase === 'loop') {
      for (const [cut] of SHOTS) {
        if (cut === 0) continue;
        const dt = ms - cut;
        if (dt >= 0 && dt < 420) {
          const u = dt / 420;
          g.globalAlpha = Math.sin(u * Math.PI) * 0.42;
          const y = isSponsor ? 540 : isWide ? 240 : 520;
          const gr = g.createLinearGradient(0, y, W, y);
          gr.addColorStop(0, 'rgba(56,230,255,0)');
          gr.addColorStop(0.5, isSponsor ? 'rgba(255,200,87,0.92)' : 'rgba(224,170,255,0.9)');
          gr.addColorStop(1, 'rgba(56,230,255,0)');
          g.fillStyle = gr;
          g.fillRect(0, y - 4, W, 8);
        }
      }
    }
    g.globalAlpha = 1;
  }

  function frame(now) {
    if (!sec || !sec.classList.contains('on') || document.hidden || calm.matches) {
      stop();
      return;
    }
    const elapsed = now - t0;
    if (phase === 'intro') {
      if (elapsed < INTRO_MS) {
        applyIntroState(elapsed);
      } else {
        // Seamless one-time handoff into infinite loop (NO repeat of intro!)
        clearIntroInlineStyles();
        phase = 'loop';
        t0 = now - (elapsed - INTRO_MS);
        lastShot = -1;
        applyLoopState((now - t0) % LOOP_MS, false);
      }
    } else {
      applyLoopState(elapsed % LOOP_MS, false);
    }
    raf = requestAnimationFrame(frame);
  }

  function init(el) {
    if (sec === el && cv) return;
    sec = el;
    cv = sec.querySelector('.eg-cv');
    camEl = sec.querySelector('.eg-cam');
    lowerEl = sec.querySelector('.eg-lower');
    alfEl = sec.querySelector('.alf');
    progFill = sec.querySelector('.eg-loop-bar i');
    shotEls = [...sec.querySelectorAll('.eg-shot')];
    kwEls = [...sec.querySelectorAll('.eg-kw')];
    smilePath = sec.querySelector('.eg-smile-path');
    if (cv) {
      cv.width = W;
      cv.height = H;
      g = cv.getContext('2d');
    }
    if (!routes.length) buildScene();
  }

  function play(el) {
    if (!el) return;
    stop();
    init(el);
    lastShot = -1;
    lastKw = -1;
    clearIntroInlineStyles();
    // Measure sponsor & partner centers once at unscaled wide layout before motion begins
    measureAnchors();
    if (calm.matches || document.hidden) {
      phase = 'static';
      applyLoopState(0, true);
      if (smilePath) smilePath.classList.add('draw');
      return;
    }
    phase = 'intro';
    t0 = performance.now();
    applyIntroState(0);
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (typeof Ribbons !== 'undefined' && sec) Ribbons.stop(sec);
  }

  function seek(ms, targetPhase = 'loop') {
    if (!sec) return;
    stop();
    measureAnchors();
    lastShot = -1;
    lastKw = -1;
    phase = targetPhase;
    if (targetPhase === 'intro') {
      applyIntroState(clamp(ms, 0, INTRO_MS));
    } else {
      clearIntroInlineStyles();
      applyLoopState(((ms % LOOP_MS) + LOOP_MS) % LOOP_MS, false);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (sec && sec.classList.contains('on') && !calm.matches) play(sec);
  });
  calm.addEventListener?.('change', () => {
    if (sec && sec.classList.contains('on')) play(sec);
  });

  return { play, stop, seek };
})();
