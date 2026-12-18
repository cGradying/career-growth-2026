// Closing slide (#egress) full-screen 18s cinematic motion-reel loop:
// Drives a GPU-composited 3D virtual camera (.eg-cam inside perspective .eg-reel-vp) through 6 authored shots:
//   Shot 1 (0.0–2.4s):  Extreme macro close-up panning across giant CAREER GROWTH letterforms
//   Shot 2 (2.4–4.8s):  Low-angle "look up" monolith of AWS SBG PUP + sweeping amber smile arc
//   Shot 3 (4.8–7.4s):  Angled 3D floating console screen showing live AWS cloud traces & real SBD tracks
//   Shot 4 (7.4–10.2s): Full-bleed kinetic whip-cuts (Learn. / Build. / Deploy. / Grow.)
//   Shot 5 (10.2–12.6s): Reverse-angle pull-back across "Thank you for unwrapping the future."
//   Shot 6 (12.6–18.0s): Flat wide hero photo-op hold (CAREER GROWTH + sponsors + partners + Alf at 100%)
// Runs ONLY while #egress is active and visible; locks calmly on Shot 6 under prefers-reduced-motion.
window.Egress = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const CYCLE_MS = 18000;
  const KWORDS = ['Learn.', 'Build.', 'Deploy.', 'Grow.'];
  const PACKET_COLORS = ['#38E6FF', '#C77DFF', '#FFC857', '#F4ECFF'];

  // Smooth easing helpers
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { const u = clamp(t); return u * u * (3 - 2 * u); };
  const easeOut = t => 1 - (1 - clamp(t)) ** 3;

  // Shot intervals: [start, end, shotIndex]
  const SHOTS = [
    [0, 2400, 0],     // Macro close-up across giant CAREER GROWTH
    [2400, 4800, 1],  // Low-angle look-up AWS SBG PUP monolith
    [4800, 7400, 2],  // Angled 3D floating screen in space
    [7400, 10200, 3], // Kinetic whip-cuts: Learn. Build. Deploy. Grow.
    [10200, 12600, 4],// Reverse pull-back gratitude
    [12600, 18000, 5],// Wide flat hero photo-op hold (5.4s crisp!)
  ];

  let sec = null, cv = null, g = null, raf = 0, t0 = 0, W = 1920, H = 1080;
  let lastShot = -1, lastKw = -1;
  let progFill = null, shotEls = [], kwEls = [], smilePath = null, camEl = null;
  let routes = [], packets = [], nodes = [], sparks = [], poolSprites = [];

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
      makePoolSprite('rgba(255, 168, 38, 0.11)'),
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
            nodes.push({ x, y, ph: (x * 0.01 + y * 0.02), big: k === r.length - 1 });
          }
        }
      }
    }
    packets = routes.map((_, idx) => ({
      route: idx,
      u: (idx * 0.17) % 1,
      speed: 0.09 + (idx % 3) * 0.03,
      color: PACKET_COLORS[idx % PACKET_COLORS.length],
    }));
    sparks = Array.from({ length: 42 }, (_, idx) => ({
      x: 40 + ((idx * 179) % 1840),
      y: 30 + ((idx * 103) % 980),
      s: idx % 5 === 0 ? 5 : 3,
      ph: idx * 0.77,
      sp: 0.0014 + (idx % 4) * 0.0005,
      col: idx % 7 === 0 ? '255,200,87' : idx % 3 === 0 ? '56,230,255' : '224,170,255',
    }));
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

  // Virtual 3D camera pose per shot [tx, ty, rxDeg, ryDeg, rzDeg, scale]
  function cameraTransform(shot, p, kw) {
    if (shot === 0) {
      // Shot 1: Extreme macro close-up gliding left -> right across giant cropped CAREER GROWTH
      const u = smooth(p);
      return `translate3d(${lerp(420, -340, u).toFixed(1)}px, ${lerp(90, -25, u).toFixed(1)}px, 0) rotateX(${lerp(12, -4, u).toFixed(2)}deg) rotateY(${lerp(-14, 10, u).toFixed(2)}deg) rotateZ(${lerp(-4, 1.5, u).toFixed(2)}deg) scale(${lerp(2.45, 2.05, u).toFixed(3)})`;
    }
    if (shot === 1) {
      // Shot 2: Dramatic low-angle look-up at the towering AWS SBG PUP monolith
      const u = easeOut(p);
      return `translate3d(0px, ${lerp(180, 42, u).toFixed(1)}px, 0) rotateX(${lerp(36, 16, u).toFixed(2)}deg) rotateY(${lerp(-10, 6, u).toFixed(2)}deg) rotateZ(${lerp(-2, 0, u).toFixed(2)}deg) scale(${lerp(1.48, 1.18, u).toFixed(3)})`;
    }
    if (shot === 2) {
      // Shot 3: Angled 3D floating console screen drifting in space
      const u = smooth(p);
      return `translate3d(${lerp(-70, 50, u).toFixed(1)}px, ${lerp(20, -18, u).toFixed(1)}px, 0) rotateX(${lerp(15, 7, u).toFixed(2)}deg) rotateY(${lerp(-24, 18, u).toFixed(2)}deg) rotateZ(${lerp(-2.5, 1.5, u).toFixed(2)}deg) scale(${lerp(1.06, 1.12, u).toFixed(3)})`;
    }
    if (shot === 3) {
      // Shot 4: Kinetic whip-cuts — each word gets its own camera angle & push-in!
      const poses = [
        [0, 0, 8, -8, -2.5, 1.28],
        [40, -15, -6, 12, 2.5, 1.42],
        [-30, 10, 14, -10, -1.5, 1.56],
        [0, 0, 0, 0, 0, 1.14],
      ];
      const base = poses[kw] || poses[0];
      const subP = (p * KWORDS.length) % 1;
      const sc = base[5] + easeOut(subP) * 0.14;
      return `translate3d(${base[0]}px, ${base[1]}px, 0) rotateX(${base[2]}deg) rotateY(${base[3]}deg) rotateZ(${base[4]}deg) scale(${sc.toFixed(3)})`;
    }
    if (shot === 4) {
      // Shot 5: Reverse-angle pull-back across "Thank you for unwrapping the future."
      const u = easeOut(p);
      return `translate3d(${lerp(90, 0, u).toFixed(1)}px, ${lerp(-35, 0, u).toFixed(1)}px, 0) rotateX(${lerp(-14, 0, u).toFixed(2)}deg) rotateY(${lerp(18, 0, u).toFixed(2)}deg) rotateZ(${lerp(2, 0, u).toFixed(2)}deg) scale(${lerp(1.26, 1.0, u).toFixed(3)})`;
    }
    // Shot 6: Dead-flat crisp wide hero photo-op hold (5.4s, zero camera distortion!)
    return 'translate3d(0px, 0px, 0) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(1)';
  }

  function applyState(ms, staticOnly = false) {
    let shot = 5, start = 12600, end = 18000;
    for (const [a, b, idx] of SHOTS) {
      if (ms >= a && ms < b) { shot = idx; start = a; end = b; break; }
    }
    const p = clamp((ms - start) / (end - start));
    const kw = shot === 3 ? Math.min(KWORDS.length - 1, Math.floor(p * KWORDS.length)) : 0;

    if (shot !== lastShot) {
      lastShot = shot;
      if (sec) {
        sec.dataset.egShot = String(shot);
        sec.classList.toggle('eg-wide', shot === 5);
        sec.classList.toggle('eg-reel-on', shot !== 5);
      }
      shotEls.forEach((el, k) => el.classList.toggle('is-on', k === shot));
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
        : cameraTransform(shot, p, kw);
    }
    if (progFill) progFill.style.transform = `scaleX(${(ms / CYCLE_MS).toFixed(4)})`;
    drawCanvas(ms, shot, staticOnly);
  }

  function drawCanvas(ms, shot, staticOnly = false) {
    if (!g) return;
    g.clearRect(0, 0, W, H);
    const t = ms * 0.001;
    const isWide = shot === 5;

    // 1. Pre-baked breathing aurora pools (fast even on mid-range/software GPUs)
    const ox = Math.sin(t * 0.38) * 110;
    const oy = Math.cos(t * 0.29) * 44;
    const pools = isWide
      ? [
          [poolSprites[0], 540 + ox * 0.5, 250 + oy * 0.4, 560],
          [poolSprites[1], 1380 - ox * 0.5, 240 - oy * 0.4, 500],
          [poolSprites[2], 960, 320, 440],
        ]
      : [
          [poolSprites[0], 620 + ox, 460 + oy, 760],
          [poolSprites[1], 1320 - ox * 0.9, 420 - oy, 680],
          [poolSprites[2], 960 + ox * 0.4, 580, 620],
        ];
    for (const [spr, x, y, rad] of pools) {
      if (spr) g.drawImage(spr, x - rad, y - rad, rad * 2, rad * 2);
    }

    // 2. Orthogonal AWS cloud-architecture traces
    g.lineWidth = isWide ? 1.5 : 2.1;
    g.strokeStyle = isWide ? 'rgba(224, 170, 255, 0.17)' : 'rgba(224, 170, 255, 0.26)';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const r of routes) {
      g.beginPath();
      g.moveTo(r[0][0], r[0][1]);
      for (let k = 1; k < r.length; k++) g.lineTo(r[k][0], r[k][1]);
      g.stroke();
    }

    // 3. Node junctions
    for (const n of nodes) {
      const pulse = staticOnly ? 0.58 : 0.42 + 0.48 * Math.sin(t * 2.4 + n.ph);
      g.globalAlpha = pulse;
      g.fillStyle = n.big ? '#38E6FF' : '#E0AAFF';
      const sz = n.big ? (isWide ? 7 : 10) : (isWide ? 4 : 6);
      g.fillRect(n.x - sz / 2, n.y - sz / 2, sz, sz);
    }

    // 4. Traveling glowing packets
    if (!staticOnly) {
      for (const pk of packets) {
        const u = (pk.u + t * pk.speed) % 1;
        const [px, py] = routePoint(routes[pk.route], u);
        g.globalAlpha = 0.28;
        g.fillStyle = pk.color;
        g.fillRect(px - 11, py - 11, 22, 22);
        g.globalAlpha = 0.96;
        g.fillRect(px - 4, py - 4, 8, 8);
      }
    }

    // 5. Micro-pixel sparks
    for (const sp of sparks) {
      if (isWide && sp.y > 460) continue; // keep bottom sponsor/partner zone ultra clean in wide photo hold
      const a = staticOnly ? 0.3 : Math.max(0, 0.16 + 0.55 * Math.sin(ms * sp.sp + sp.ph));
      g.globalAlpha = a;
      g.fillStyle = `rgb(${sp.col})`;
      g.fillRect(sp.x, sp.y, sp.s, sp.s);
    }

    // 6. Crisp anamorphic light-streak flash on shot cuts (subtle, theatrical, zero strobe!)
    if (!staticOnly) {
      for (const [cut] of SHOTS) {
        if (cut === 0) continue;
        const dt = ms - cut;
        if (dt >= 0 && dt < 340) {
          const u = dt / 340;
          const a = Math.sin(u * Math.PI) * 0.45;
          g.globalAlpha = a;
          const y = isWide ? 240 : 520;
          const gr = g.createLinearGradient(0, y, W, y);
          gr.addColorStop(0, 'rgba(56,230,255,0)');
          gr.addColorStop(0.5, 'rgba(224,170,255,0.9)');
          gr.addColorStop(1, 'rgba(255,200,87,0)');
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
    applyState((now - t0) % CYCLE_MS, false);
    raf = requestAnimationFrame(frame);
  }

  function init(el) {
    if (sec === el && cv) return;
    sec = el;
    cv = sec.querySelector('.eg-cv');
    camEl = sec.querySelector('.eg-cam');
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
    if (calm.matches || document.hidden) {
      applyState(13200, true); // static wide Shot 6 hero photo-op frame!
      if (smilePath) smilePath.classList.add('draw');
      return;
    }
    t0 = performance.now();
    applyState(0, false);
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  // Deterministic seek for QA/preview captures
  function seek(ms) {
    if (!sec) return;
    stop();
    lastShot = -1;
    lastKw = -1;
    applyState(((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS, false);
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
