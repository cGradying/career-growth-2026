// The living sky's snow, pixel cross twinkles, and celebration bursts on one canvas under every slide.
// Sky.burst(x, y, n, mode) throws sparkles out of a point; Sky.configure({ snow, speed, calm, glow }) tunes live atmosphere.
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
  const cfg = { snow: 100, speed: 100, calm: false, glow: 100 };
  let W = 0, H = 0, dpr = 1, baseCount = 110, flakes = [], twinkles = [], sparks = [], raf = 0, last = 0;

  const isCalm = () => calm.matches || cfg.calm;

  const spawn = top => {
    const z = Math.random(), big = z > 0.9;
    return {
      x: Math.random() * W, y: top ? -40 * dpr : Math.random() * H, z, big,
      s: big ? (16 + Math.random() * 16) * dpr : Math.round(1 + z * 3) * 2 * dpr,
      v: (14 + z * 46) * dpr, ph: Math.random() * 6.28, c: COLORS[(Math.random() * 3) | 0], a: 0.35 + z * 0.55,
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

  function syncPool() {
    const target = Math.max(0, Math.round(baseCount * (cfg.snow / 100)));
    while (flakes.length < target) flakes.push(spawn(false));
    if (flakes.length > target) flakes.length = target;
  }

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = cv.width = Math.round(innerWidth * dpr); H = cv.height = Math.round(innerHeight * dpr);
    baseCount = Math.round(90 * Math.min(2, (innerWidth * innerHeight) / (1920 * 1080)) + 20);
    flakes = [];
    syncPool();
    const twCount = Math.max(10, Math.round(18 * Math.min(1.6, (innerWidth * innerHeight) / (1920 * 1080))));
    twinkles = Array.from({ length: twCount }, spawnTwinkle);
    if (isCalm()) draw(0, 0);
  }

  function draw(t, dt) {
    ctx.clearRect(0, 0, W, H);
    const quiet = document.documentElement.dataset.mood === 'quiet' ? 0.45 : 1;
    const spMul = (cfg.speed / 100) * quiet;
    const glowMul = Math.max(0.2, Math.min(1.6, cfg.glow / 100));

    for (const tw of twinkles) {
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tw.ph + t * tw.sp));
      const alpha = Math.min(0.95, tw.a * pulse * glowMul * (quiet < 1 ? 0.7 : 1));
      const x = Math.round(tw.x), y = Math.round(tw.y), arm = Math.round(tw.arm), px = tw.px;
      ctx.fillStyle = `rgba(${tw.c},${alpha})`;
      ctx.fillRect(x - arm, y - Math.floor(px / 2), arm * 2 + px, px);
      ctx.fillRect(x - Math.floor(px / 2), y - arm, px, arm * 2 + px);
    }

    for (const f of flakes) {
      f.y += f.v * dt * spMul;
      f.x += Math.sin(f.ph + t * (0.0004 + f.z * 0.0005)) * 0.35 * dpr * (cfg.speed / 100);
      if (f.y > H + 40 * dpr) Object.assign(f, spawn(true));
      if (f.big) {
        if (!sprite.complete || !sprite.naturalWidth) continue;
        ctx.globalAlpha = f.a * 0.8;
        ctx.drawImage(sprite, f.x, f.y, f.s, f.s);
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = `rgba(${f.c},${f.a})`;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s); // pixel snow: square, on the pixel grid
      }
    }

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
    draw(t, dt);
    raf = requestAnimationFrame(frame);
  }
  sprite.onload = () => { if (isCalm()) draw(0, 0); };
  const run = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (isCalm()) sparks = [];
    if (!isCalm() && !document.hidden) raf = requestAnimationFrame(frame);
    else draw(0, 0);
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
  return { burst, configure };
})();
