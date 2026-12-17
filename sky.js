// The living sky: three depths of pixel snow, pixel cross twinkles, wind gusts, shooting stars and celebration bursts on one canvas under every slide.
// Sky.burst(x, y, n, mode) throws sparkles out of a point; Sky.configure({ snow, speed, calm, glow }) tunes live atmosphere.
// Sky.warp(ms, { cx, cy }) streams every flake out of a vanishing point (chapter intro), resolving when done; Sky.gust() and Sky.shootingStar() trigger by hand.
const Sky = (() => {
  const cv = document.querySelector('#sky canvas'), ctx = cv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const sprite = new Image(); sprite.src = 'assets/flake-a.webp';
  const COLORS = ['244,236,255', '224,170,255', '186,220,255'];
  const TWINKLE_COLORS = ['244,236,255', '56,230,255', '199,125,255', '255,200,87'];
  const BURSTS = {
    default: ['#38E6FF', '#42B1FF', '#C77DFF', '#E0AAFF', '#FFC857', '#F4ECFF'],
    aurora: ['#38E6FF', '#42B1FF', '#7B2CBF', '#C77DFF', '#E0AAFF', '#F4ECFF'],
    gold: ['#FFC857', '#FFE399', '#F4ECFF', '#E0AAFF', '#C77DFF'],
  };
  const WARP_DEPTH = [0.5, 1, 1.6]; // far, mid, near: parallax of the warp stream
  const cfg = { snow: 100, speed: 100, calm: false, glow: 100 };
  let W = 0, H = 0, dpr = 1, baseCount = 110, far = [], flakes = [], near = [], twinkles = [], sparks = [], raf = 0, last = 0;
  let gustS = null, starS = null, warpS = null, nextGust = Infinity, nextStar = Infinity;
  let fall = 1, lean = 0, w = 0, wx = 0, wy = 0; // per-frame motion state shared by move()

  // Near-depth bokeh: one soft radial sprite, drawn once and reused for every near flake.
  const bokeh = document.createElement('canvas'); bokeh.width = bokeh.height = 64;
  {
    const b = bokeh.getContext('2d'), gr = b.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(244,236,255,1)'); gr.addColorStop(0.4, 'rgba(232,214,255,0.7)');
    gr.addColorStop(0.75, 'rgba(224,190,255,0.22)'); gr.addColorStop(1, 'rgba(224,170,255,0)');
    b.fillStyle = gr; b.fillRect(0, 0, 64, 64);
  }

  const isCalm = () => calm.matches || cfg.calm;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // d: 0 far (2px, slow, dim), 1 mid (pixel squares >= 4px plus a few sprite flakes), 2 near (soft bokeh).
  const spawn = (top, d = 1) => {
    const z = Math.random(), big = d === 1 && z > 0.9, c = COLORS[(Math.random() * 3) | 0];
    const s = d === 0 ? Math.max(2, Math.round(2 * dpr))
      : d === 2 ? Math.round(rnd(18, 40) * dpr)
      : big ? (16 + Math.random() * 16) * dpr : Math.round((2 + Math.round(z * 2)) * 2 * dpr);
    return {
      x: Math.random() * W, y: top ? -s - 8 * dpr : Math.random() * H, z, d, big, s, ux: 0, uy: 1,
      v: (d === 0 ? 7 + z * 9 : d === 2 ? 18 + z * 14 : 14 + z * 46) * dpr,
      ph: Math.random() * 6.28, c, fs: `rgb(${c})`,
      a: d === 0 ? 0.16 + z * 0.2 : d === 2 ? rnd(0.12, 0.25) : 0.35 + z * 0.55,
    };
  };

  const spawnTwinkle = () => ({
    x: Math.random() * W,
    y: Math.random() * H * 0.72,
    ph: Math.random() * 6.28,
    sp: 0.0014 + Math.random() * 0.0022,
    arm: (2 + ((Math.random() * 3) | 0)) * dpr,
    px: Math.max(1.5, Math.round(1.5 * dpr)),
    c: TWINKLE_COLORS[(Math.random() * TWINKLE_COLORS.length) | 0],
    a: 0.25 + Math.random() * 0.5,
  });

  function fill(arr, n, d) {
    while (arr.length < n) arr.push(spawn(false, d));
    if (arr.length > n) arr.length = n;
  }

  function syncPool() {
    const k = cfg.snow / 100;
    fill(flakes, Math.max(0, Math.round(baseCount * k)), 1);
    fill(far, Math.max(0, Math.round(baseCount * 0.7 * k)), 0);
  }

  function size() {
    dpr = 1; // pixel snow is square pixels: a 1x canvas looks the same and fills 2–4x fewer pixels per frame
    W = cv.width = Math.round(innerWidth * dpr); H = cv.height = Math.round(innerHeight * dpr);
    const area = (innerWidth * innerHeight) / (1920 * 1080);
    baseCount = Math.round(90 * Math.min(2, area) + 20);
    flakes = []; far = [];
    syncPool();
    near = Array.from({ length: Math.max(6, Math.min(10, Math.round(8 * area))) }, () => spawn(false, 2));
    const twCount = Math.max(10, Math.round(18 * Math.min(1.6, area)));
    twinkles = Array.from({ length: twCount }, spawnTwinkle);
    if (isCalm()) draw(0, 0);
  }

  const gustLevel = t => {
    const p = (t - gustS.t0) / 2200;
    if (p >= 1) { gustS = null; return 0; }
    const s = Math.sin(Math.PI * Math.max(0, p));
    return s * s; // eased in and out
  };

  // Ease in over the first 40%, hold the peak, ease out over the last 30%. A restart holds the
  // previous intensity (w0) until the new ramp passes it, so restarting never drops the speed.
  const warpLevel = t => {
    const p = Math.max(0, (t - warpS.t0) / warpS.ms);
    if (p >= 1) return 0;
    if (p < 0.4) return Math.max((p / 0.4) ** 2, warpS.w0);
    return p < 0.7 ? 1 : (1 - (p - 0.7) / 0.3) ** 2;
  };

  // Moves one flake; returns its warp speed (device px/s), 0 when not warping.
  function move(f, t, dt) {
    const n = 1 - w;
    f.y += f.v * dt * fall * n;
    f.x += (Math.sin(f.ph + t * (0.0004 + f.z * 0.0005)) * 0.35 * dpr * (cfg.speed / 100) + lean * f.v * dt) * n;
    let sp = 0;
    if (w > 0) {
      const dx = f.x - wx, dy = f.y - wy, r = Math.hypot(dx, dy) || 1;
      sp = w * (cfg.speed / 100) * (160 * dpr + r * 3) * WARP_DEPTH[f.d];
      f.ux = dx / r; f.uy = dy / r;
      f.x += f.ux * sp * dt; f.y += f.uy * sp * dt;
      const m = f.s + 8 * dpr;
      if (w > 0.05 && (f.x < -m || f.x > W + m || f.y < -m || f.y > H + m)) {
        const a = Math.random() * 6.28, r0 = rnd(0.02, 0.3) * H; // respawn near the vanishing point
        f.x = wx + Math.cos(a) * r0; f.y = wy + Math.sin(a) * r0;
      }
    }
    if (f.y > H + f.s + 40 * dpr) Object.assign(f, spawn(true, f.d));
    const m = f.s + 40 * dpr;
    if (f.x < -m) f.x += W + 2 * m; else if (f.x > W + m) f.x -= W + 2 * m;
    return sp;
  }

  function drawFlake(f, sp, boost) {
    if (f.d === 2 || f.big) {
      if (f.big && (!sprite.complete || !sprite.naturalWidth)) return;
      const s = f.d === 2 ? f.s * (1 + 0.5 * w) : f.s, o = (s - f.s) / 2;
      ctx.globalAlpha = Math.min(1, f.a * (f.big ? 0.8 : 1) * boost);
      ctx.drawImage(f.big ? sprite : bokeh, f.x - o, f.y - o, s, s);
      return;
    }
    const a = Math.min(1, f.a * boost);
    ctx.globalAlpha = a;
    ctx.fillStyle = f.fs;
    if (!sp) { ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s); return; } // pixel snow: square, on the pixel grid
    // Warp streak: a stair-stepped run of grid-aligned squares trailing back toward the vanishing point.
    const th = Math.max(2, Math.round(f.s + (3 * dpr - f.s) * Math.min(1, w * 3)));
    const n = Math.min(24, Math.max(1, Math.round((sp * 0.03) / th)));
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = a * (1 - (i / n) * 0.75);
      ctx.fillRect(Math.round(f.x - f.ux * i * th), Math.round(f.y - f.uy * i * th), th, th);
    }
  }

  function drawStar(t) {
    const s = starS, p = Math.max(0, (t - s.t0) / s.dur);
    if (p >= 1) { starS = null; return; }
    const e = 1 - (1 - p) * (1 - p) * 0.5 - 0.5 * (1 - p); // mild ease-out
    const len = Math.hypot(s.dx, s.dy), ux = s.dx / len, uy = s.dy / len;
    const hx = s.x0 + s.dx * e, hy = s.y0 + s.dy * e;
    const fade = p > 0.7 ? (1 - p) / 0.3 : 1;
    const sz = Math.max(2, Math.round(3 * dpr)), n = Math.ceil(Math.min(e * len, len * 0.4) / sz);
    ctx.fillStyle = 'rgb(224,170,255)';
    for (let i = 1; i <= n; i++) {
      ctx.globalAlpha = fade * 0.85 * (1 - i / (n + 1));
      ctx.fillRect(Math.round(hx - ux * i * sz), Math.round(hy - uy * i * sz), sz, sz);
    }
    const hs = Math.round(5 * dpr), arm = Math.round(4 * dpr), x = Math.round(hx - hs / 2), y = Math.round(hy - hs / 2);
    ctx.fillStyle = '#FFE9B0';
    ctx.globalAlpha = fade * 0.55;
    ctx.fillRect(x - arm, y + ((hs - sz) >> 1), hs + arm * 2, sz);
    ctx.fillRect(x + ((hs - sz) >> 1), y - arm, sz, hs + arm * 2);
    ctx.globalAlpha = fade;
    ctx.fillRect(x, y, hs, hs);
  }

  function draw(t, dt) {
    ctx.clearRect(0, 0, W, H);
    const quiet = document.documentElement.dataset.mood === 'quiet' ? 0.45 : 1;
    const spMul = (cfg.speed / 100) * quiet;
    const glowMul = Math.max(0.2, Math.min(1.6, cfg.glow / 100));
    const g = gustS ? gustLevel(t) : 0;
    fall = spMul * (1 + 0.8 * g);
    lean = gustS ? gustS.dir * g * 0.9 * spMul : 0;
    w = warpS ? warpLevel(t) : 0;
    if (warpS) { wx = warpS.cx; wy = warpS.cy; }
    const boost = 1 + 0.7 * w;

    for (const tw of twinkles) {
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tw.ph + t * tw.sp));
      const alpha = Math.min(0.95, tw.a * pulse * glowMul * (quiet < 1 ? 0.7 : 1) * boost);
      const x = Math.round(tw.x), y = Math.round(tw.y), arm = Math.round(tw.arm), px = tw.px;
      let ax = arm, ay = arm;
      if (w > 0) { // stretch along the warp direction
        const dx = tw.x - wx, dy = tw.y - wy, r = Math.hypot(dx, dy) || 1;
        ax = Math.round(arm * (1 + 2 * w * Math.abs(dx) / r)); ay = Math.round(arm * (1 + 2 * w * Math.abs(dy) / r));
      }
      ctx.fillStyle = `rgba(${tw.c},${alpha})`;
      ctx.fillRect(x - ax, y - Math.floor(px / 2), ax * 2 + px, px);
      ctx.fillRect(x - Math.floor(px / 2), y - ay, px, ay * 2 + px);
    }

    if (starS) drawStar(t);
    for (const f of far) drawFlake(f, move(f, t, dt), boost);
    for (const f of flakes) drawFlake(f, move(f, t, dt), boost);
    for (const f of near) drawFlake(f, move(f, t, dt), boost);

    for (let k = sparks.length - 1; k >= 0; k--) {
      const p = sparks[k];
      p.life -= dt; if (p.life <= 0) { sparks.splice(k, 1); continue; }
      p.vy += 900 * dpr * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    if (t >= nextGust) gust();
    if (t >= nextStar) shootingStar();
    draw(t, dt);
    raf = requestAnimationFrame(frame);
  }

  function endWarp() {
    if (!warpS) return;
    const { resolve, timer } = warpS;
    clearTimeout(timer); warpS = null; resolve();
  }

  sprite.onload = () => { if (isCalm()) draw(0, 0); };
  const run = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (isCalm()) { sparks = []; gustS = starS = null; endWarp(); }
    if (!isCalm() && !document.hidden) {
      const now = performance.now();
      nextGust = now + rnd(30000, 60000); nextStar = now + rnd(25000, 45000);
      raf = requestAnimationFrame(frame);
    } else draw(0, 0);
  };
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', run);
  size(); run();

  function configure(next = {}) {
    let poolDirty = false, runDirty = false;
    if (typeof next.snow === 'number' && Number.isFinite(next.snow)) {
      const v = Math.max(0, Math.min(200, Math.round(next.snow)));
      if (v !== cfg.snow) { cfg.snow = v; poolDirty = true; }
    }
    if (typeof next.speed === 'number' && Number.isFinite(next.speed)) cfg.speed = Math.max(0, Math.min(200, Math.round(next.speed)));
    if (typeof next.glow === 'number' && Number.isFinite(next.glow)) cfg.glow = Math.max(0, Math.min(160, Math.round(next.glow)));
    if (typeof next.calm === 'boolean' && next.calm !== cfg.calm) { cfg.calm = next.calm; runDirty = true; }
    if (poolDirty) syncPool();
    if (runDirty) run();
    else if (isCalm()) draw(0, 0);
  }

  function burst(x = innerWidth / 2, y = innerHeight / 2, n = 90, mode = 'default') {
    if (isCalm()) return;
    const pal = BURSTS[mode] || BURSTS.default;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = (300 + Math.random() * 700) * dpr;
      sparks.push({ x: x * dpr, y: y * dpr, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 500 * dpr, s: (3 + Math.round(Math.random() * 4)) * dpr, c: pal[k % pal.length], life: 1 + Math.random() * 0.8 });
    }
  }

  // Snow leans sideways and speeds up ~1.8x for 2.2 s. Ignored while one is already blowing.
  function gust() {
    nextGust = performance.now() + rnd(30000, 60000);
    if (isCalm() || gustS) return;
    gustS = { t0: performance.now(), dir: Math.random() < 0.5 ? -1 : 1 };
  }

  // One bright streak across the top 30% in 0.8 s. Never more than one at a time.
  function shootingStar() {
    nextStar = performance.now() + rnd(25000, 45000);
    if (isCalm() || starS) return;
    const dir = Math.random() < 0.5 ? -1 : 1, dist = W * rnd(0.28, 0.4), ang = rnd(0.25, 0.45);
    const x0 = dir > 0 ? W * rnd(0.06, 0.4) : W * rnd(0.6, 0.94), y0 = H * rnd(0.03, 0.1);
    starS = { t0: performance.now(), dur: 800, x0, y0, dx: Math.cos(ang) * dist * dir, dy: Math.min(Math.sin(ang) * dist, H * 0.28 - y0) };
  }

  function warp(ms = 1600, opts = {}) {
    if (isCalm()) return Promise.resolve();
    ms = Number.isFinite(ms) && ms > 0 ? ms : 1600;
    const w0 = warpS ? w : 0;
    endWarp();
    return new Promise(resolve => {
      const s = warpS = {
        t0: performance.now(), ms, w0, resolve,
        cx: (Number.isFinite(opts.cx) ? opts.cx : innerWidth / 2) * dpr,
        cy: (Number.isFinite(opts.cy) ? opts.cy : innerHeight * 0.46) * dpr,
      };
      s.timer = setTimeout(() => { if (warpS === s) warpS = null; resolve(); }, ms);
    });
  }

  return { burst, configure, warp, gust, shootingStar };
})();
