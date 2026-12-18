// Closing slide (egress) looped motion-graphics stage:
// Synthesizes kinetic wordmarks, ambient aurora pools, an AWS-inspired orthogonal cloud-node network,
// a sweeping amber smile-arc, and subtle corner viewfinder brackets — keeping sponsors & Alf anchored
// and clear so guests can snap crisp event photos at any moment.
// Runs ONLY while #egress is active and visible; rests calmly on Beat 0 under prefers-reduced-motion.
window.Egress = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const CYCLE_MS = 12800;
  // [startMs, endMs, beatIndex] — Beat 0 holds longest (4.6s) so cameras almost always catch the title!
  const BEATS = [
    [0, 4600, 0],     // CAREER / GROWTH + Unwrap the Future · 2026 pill
    [4600, 7400, 1],  // Learn. Build. Deploy. Grow.
    [7400, 10200, 2], // AWS SBG PUP + sweeping smile arc
    [10200, 12800, 3],// Thank you for unwrapping the future.
  ];
  const KWORDS = ['Learn.', 'Build.', 'Deploy.', 'Grow.'];
  const PACKET_COLORS = ['#38E6FF', '#C77DFF', '#FFC857', '#F4ECFF'];

  let sec = null, cv = null, g = null, raf = 0, t0 = 0, W = 1920, H = 1080, dpr = 1;
  let lastBeat = -1, lastKw = -1;
  let routes = [], packets = [], nodes = [], sparks = [], poolSprites = [];
  let progFill = null, beatsEls = [], kwEls = [], smilePath = null;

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
      makePoolSprite('rgba(123, 44, 191, 0.28)'),
      makePoolSprite('rgba(56, 230, 255, 0.13)'),
      makePoolSprite('rgba(255, 168, 38, 0.085)'),
    ];
    // Orthogonal AWS cloud-architecture routes tucked gently around left, right, and upper-horizon edges
    // so the center title & faces stay clean and uncluttered.
    routes = [
      [[0, 220], [180, 220], [220, 260], [220, 410], [340, 410]],
      [[0, 350], [130, 350], [130, 520], [280, 520]],
      [[1920, 200], [1740, 200], [1700, 240], [1700, 390], [1580, 390]],
      [[1920, 370], [1790, 370], [1790, 540], [1640, 540]],
      [[120, 0], [120, 120], [290, 120], [330, 160], [490, 160]],
      [[1800, 0], [1800, 110], [1620, 110], [1580, 150], [1430, 150]],
      [[340, 410], [340, 500], [450, 500]],
      [[1580, 390], [1580, 480], [1470, 480]],
    ];
    nodes = [];
    const seen = new Set();
    for (const r of routes) {
      for (let k = 0; k < r.length; k++) {
        if (k === 0 || k === r.length - 1 || k === 2) {
          const [x, y] = r[k];
          const key = `${x},${y}`;
          if (!seen.has(key) && x > 20 && x < 1900 && y > 20) {
            seen.add(key);
            nodes.push({ x, y, ph: Math.random() * 6.28, big: k === r.length - 1 });
          }
        }
      }
    }
    packets = routes.map((r, idx) => ({
      route: idx,
      u: (idx * 0.19) % 1,
      speed: 0.085 + (idx % 3) * 0.025,
      color: PACKET_COLORS[idx % PACKET_COLORS.length],
    }));
    sparks = Array.from({ length: 34 }, (_, idx) => ({
      x: 40 + ((idx * 173) % 1840),
      y: 30 + ((idx * 97) % 520),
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
      lens.push(l);
      total += l;
    }
    let d = Math.max(0, Math.min(1, u)) * total;
    for (let k = 0; k < lens.length; k++) {
      if (d <= lens[k] || k === lens.length - 1) {
        const t = lens[k] ? d / lens[k] : 0;
        return [r[k][0] + (r[k + 1][0] - r[k][0]) * t, r[k][1] + (r[k + 1][1] - r[k][1]) * t];
      }
      d -= lens[k];
    }
    return r[0];
  }

  function setBeat(b, kw = 0) {
    if (b !== lastBeat) {
      lastBeat = b;
      beatsEls.forEach((el, k) => el.classList.toggle('is-on', k === b));
      if (sec) sec.dataset.egBeat = String(b);
      if (b === 2 && smilePath) {
        // Restart crisp SVG smile-arc draw cleanly
        smilePath.classList.remove('draw');
        void smilePath.getBoundingClientRect();
        smilePath.classList.add('draw');
      }
    }
    if (b === 1 && kw !== lastKw) {
      lastKw = kw;
      kwEls.forEach((el, k) => el.classList.toggle('is-on', k === kw));
    } else if (b !== 1) {
      lastKw = -1;
    }
  }

  function drawCanvas(ms, staticOnly = false) {
    if (!g) return;
    g.clearRect(0, 0, W, H);
    const t = ms * 0.001;

    // 1. Soft breathing ambient pools (pre-baked sprites — fast even on software GPUs!)
    const ox = Math.sin(t * 0.35) * 90;
    const oy = Math.cos(t * 0.28) * 32;
    const pools = [
      [poolSprites[0], 560 + ox, 270 + oy, 560],
      [poolSprites[1], 1360 - ox * 0.8, 250 - oy, 500],
      [poolSprites[2], 960 + ox * 0.4, 340, 440],
    ];
    for (const [spr, x, y, rad] of pools) {
      if (spr) g.drawImage(spr, x - rad, y - rad, rad * 2, rad * 2);
    }

    // 2. Subtle orthogonal AWS cloud-bus routes
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(224, 170, 255, 0.19)';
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
      const pulse = staticOnly ? 0.65 : 0.45 + 0.45 * Math.sin(t * 2.1 + n.ph);
      g.globalAlpha = pulse;
      g.fillStyle = n.big ? '#38E6FF' : '#E0AAFF';
      const sz = n.big ? 8 : 5;
      g.fillRect(n.x - sz / 2, n.y - sz / 2, sz, sz);
    }

    // 4. Traveling glowing data packets (skip motion on staticOnly)
    if (!staticOnly) {
      for (const pk of packets) {
        const u = (pk.u + t * pk.speed) % 1;
        const [px, py] = routePoint(routes[pk.route], u);
        g.globalAlpha = 0.28;
        g.fillStyle = pk.color;
        g.fillRect(px - 10, py - 10, 20, 20);
        g.globalAlpha = 0.96;
        g.fillRect(px - 4, py - 4, 8, 8);
      }
    }

    // 5. Minimal micro-pixel sparks framing the upper backdrop
    for (const sp of sparks) {
      const a = staticOnly ? 0.35 : Math.max(0, 0.18 + 0.55 * Math.sin(ms * sp.sp + sp.ph));
      g.globalAlpha = a;
      g.fillStyle = `rgb(${sp.col})`;
      g.fillRect(sp.x, sp.y, sp.s, sp.s);
    }

    // 6. Brief subtle horizontal seam sweep on beat change (never blinds faces!)
    if (!staticOnly) {
      for (const [start] of BEATS) {
        if (start === 0) continue;
        const dt = ms - start;
        if (dt >= 0 && dt < 420) {
          const u = dt / 420;
          const x = 360 + u * 1200;
          const a = Math.sin(u * Math.PI) * 0.42;
          g.globalAlpha = a;
          const sg = g.createLinearGradient(x - 220, 260, x + 220, 260);
          sg.addColorStop(0, 'rgba(56,230,255,0)');
          sg.addColorStop(0.5, 'rgba(224,170,255,0.85)');
          sg.addColorStop(1, 'rgba(56,230,255,0)');
          g.fillStyle = sg;
          g.fillRect(x - 220, 120, 440, 280);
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
    const ms = (now - t0) % CYCLE_MS;
    let beat = 0;
    for (const [a, b, idx] of BEATS) {
      if (ms >= a && ms < b) { beat = idx; break; }
    }
    const kw = beat === 1 ? Math.min(KWORDS.length - 1, Math.floor(((ms - 4600) / 2800) * KWORDS.length)) : 0;
    setBeat(beat, kw);
    if (progFill) progFill.style.transform = `scaleX(${(ms / CYCLE_MS).toFixed(4)})`;
    drawCanvas(ms, false);
    raf = requestAnimationFrame(frame);
  }

  function init(el) {
    if (sec === el && cv) return;
    sec = el;
    cv = sec.querySelector('.eg-cv');
    progFill = sec.querySelector('.eg-loop-bar i');
    beatsEls = [...sec.querySelectorAll('.eg-beat')];
    kwEls = [...sec.querySelectorAll('.eg-kw')];
    smilePath = sec.querySelector('.eg-smile-path');
    if (cv) {
      dpr = 1;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g = cv.getContext('2d');
      if (g) g.scale(dpr, dpr);
    }
    if (!routes.length) buildScene();
  }

  function play(el) {
    if (!el) return;
    stop();
    init(el);
    lastBeat = -1;
    lastKw = -1;
    setBeat(0, 0);
    if (calm.matches || document.hidden) {
      if (progFill) progFill.style.transform = 'scaleX(0)';
      drawCanvas(0, true);
      if (smilePath) smilePath.classList.add('draw');
      return;
    }
    t0 = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (sec && sec.classList.contains('on') && !calm.matches) play(sec);
  });
  calm.addEventListener?.('change', () => {
    if (sec && sec.classList.contains('on')) play(sec);
  });

  return { play, stop, setBeat: b => { if (sec) { lastBeat = -1; setBeat(b, 0); } } };
})();
