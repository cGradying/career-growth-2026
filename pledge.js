// The Pledge (#pledge): tracks fragment progression (.pl-step.visible) via MutationObserver,
// applies exclusive .is-cur / .is-past states, updates progress bar & live chrome labels,
// and drives a lightweight ambient Canvas 2D stardust + halo backdrop while #pledge is .on.
window.Pledge = (() => {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const W = 1920;
  const H = 1080;
  const TAU = Math.PI * 2;
  const CX = 960;
  const CY = 520;
  const MOTE_COUNT = 28;
  const SPARK_COUNT = 36;
  const WAVE_MS = 1100;
  const BURST_MS = 2200;

  let sec = null;
  let cv = null;
  let ctx = null;
  let progFill = null;
  let countEl = null;
  let labelEl = null;
  let hintEl = null;
  let steps = [];
  let totalLines = 16;

  let secObserver = null;
  let stepObserver = null;
  let syncing = false;
  let initialized = false;

  let curState = 'intro';
  let curStep = 0;

  let raf = 0;
  let lastNow = 0;
  let ambientTime = 0;
  let bloom = 0;
  let haloPulse = 0;

  let sprites = [];
  let motes = [];
  let waves = [];
  let bursts = [];
  let sparks = [];

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const easeOut = t => 1 - (1 - clamp(t)) ** 3;
  const easeOutQuart = t => 1 - (1 - clamp(t)) ** 4;
  const lerp = (a, b, t) => a + (b - a) * t;

  function makeGlowSprite(rgb) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb}, 0.95)`);
    gr.addColorStop(0.26, `rgba(${rgb}, 0.45)`);
    gr.addColorStop(0.62, `rgba(${rgb}, 0.1)`);
    gr.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  function buildScene() {
    sprites = [
      makeGlowSprite('224,170,255'), // lilac
      makeGlowSprite('199,125,255'), // violet-lilac
      makeGlowSprite('255,200,87'),  // warm gold
      makeGlowSprite('244,236,255'), // ice
    ];
    motes = Array.from({ length: MOTE_COUNT }, (_, i) => {
      const seed = (i + 1) * 1.6180339;
      return {
        x: ((i * 197 + 91) % 1840) + 40,
        y: ((i * 139 + 57) % 1040) + 20,
        vy: 12 + (i % 5) * 4.5,
        swayAmp: 12 + (i % 4) * 6,
        swayFreq: 0.00035 + (i % 6) * 0.00009,
        phase: seed * TAU,
        size: 10 + (i % 4) * 5.5,
        alpha: 0.24 + (i % 5) * 0.08,
        spriteIdx: i % 3 === 0 ? 2 : i % 5 === 0 ? 3 : i % 2,
      };
    });
  }

  function isActive() {
    return Boolean(sec && sec.classList.contains('on'));
  }

  function sizeCanvas() {
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
    ctx = cv.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clearCanvas() {
    if (ctx) ctx.clearRect(0, 0, W, H);
  }

  function stopCanvas() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    lastNow = 0;
    waves.length = 0;
    bursts.length = 0;
    sparks.length = 0;
    haloPulse = 0;
    bloom = 0;
    clearCanvas();
  }

  function startCanvas() {
    if (!cv || !isActive() || calm.matches || document.hidden) {
      stopCanvas();
      return;
    }
    sizeCanvas();
    if (!sprites.length) buildScene();
    if (!raf) {
      lastNow = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  function triggerWave(warm) {
    if (calm.matches || document.hidden || !isActive() || !cv) return;
    waves.push({
      age: 0,
      dur: WAVE_MS,
      warm: Boolean(warm),
    });
    if (waves.length > 4) waves.shift();
    haloPulse = 1;
    startCanvas();
  }

  function triggerBurst() {
    if (calm.matches || document.hidden || !isActive() || !cv) return;
    bursts.length = 0;
    bursts.push({ age: 0, dur: BURST_MS });
    sparks = Array.from({ length: SPARK_COUNT }, (_, i) => {
      const angle = (i / SPARK_COUNT) * TAU + (i % 3) * 0.08;
      const speed = 110 + (i % 6) * 52;
      return {
        x: CX,
        y: CY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.72,
        age: 0,
        dur: 1200 + (i % 5) * 220,
        size: 6 + (i % 4) * 3.5,
        spriteIdx: i % 4 === 0 ? 3 : 2,
      };
    });
    haloPulse = 1;
    startCanvas();
  }

  function drawFrame(dt) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ambientTime += dt;

    const targetBloom = curState === 'end' ? 1 : curState === 'line' && curStep === totalLines ? 0.45 : 0;
    bloom = lerp(bloom, targetBloom, clamp(dt * 0.0028));
    haloPulse = Math.max(0, haloPulse - dt / 950);

    // 1. Subtle centered breathing halo ring
    const breath = 0.5 + 0.5 * Math.sin(ambientTime * 0.0011);
    const haloR = 260 + breath * 28 + haloPulse * 34 + bloom * 56;

    const wash = ctx.createRadialGradient(CX, CY, haloR * 0.12, CX, CY, haloR * 1.48);
    if (bloom > 0.25) {
      wash.addColorStop(0, `rgba(255, 229, 163, ${(0.06 + bloom * 0.13 + haloPulse * 0.06).toFixed(3)})`);
      wash.addColorStop(0.5, `rgba(255, 200, 87, ${(0.04 + bloom * 0.08).toFixed(3)})`);
      wash.addColorStop(1, 'rgba(224, 170, 255, 0)');
    } else {
      wash.addColorStop(0, `rgba(224, 170, 255, ${(0.045 + breath * 0.025 + haloPulse * 0.055).toFixed(3)})`);
      wash.addColorStop(0.55, `rgba(199, 125, 255, ${(0.025 + breath * 0.015).toFixed(3)})`);
      wash.addColorStop(1, 'rgba(18, 3, 38, 0)');
    }
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.arc(CX, CY, haloR * 1.48, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.lineWidth = 1.5 + bloom * 1.1 + haloPulse * 0.8;
    const ringAlpha = 0.12 + breath * 0.08 + haloPulse * 0.18 + bloom * 0.18;
    const ringGrad = ctx.createLinearGradient(CX - haloR, CY - haloR, CX + haloR, CY + haloR);
    ringGrad.addColorStop(0, `rgba(224, 170, 255, ${(ringAlpha * (1 - bloom * 0.4)).toFixed(3)})`);
    ringGrad.addColorStop(0.5, `rgba(255, 200, 87, ${(ringAlpha * (0.45 + bloom * 0.55)).toFixed(3)})`);
    ringGrad.addColorStop(1, `rgba(244, 236, 255, ${(ringAlpha * 0.7).toFixed(3)})`);
    ctx.strokeStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(CX, CY, haloR, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255, 229, 163, ${(0.05 + breath * 0.04 + bloom * 0.14).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(CX, CY, haloR * 1.16, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // 2. Soft lilac/gold shimmer waves on forward line advances
    for (let i = waves.length - 1; i >= 0; i--) {
      const wv = waves[i];
      wv.age += dt;
      if (wv.age >= wv.dur) {
        waves.splice(i, 1);
        continue;
      }
      const p = wv.age / wv.dur;
      const u = easeOutQuart(p);
      const fade = (1 - p) * (1 - p);
      const rx = lerp(170, 740, u);
      const ry = lerp(110, 440, u);
      ctx.save();
      ctx.strokeStyle = wv.warm
        ? `rgba(255, 200, 87, ${(fade * 0.36).toFixed(3)})`
        : `rgba(224, 170, 255, ${(fade * 0.32).toFixed(3)})`;
      ctx.lineWidth = lerp(2.6, 0.8, u);
      ctx.beginPath();
      ctx.ellipse(CX, CY, rx, ry, 0, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 229, 163, ${(fade * 0.16).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(CX, CY, rx * 0.84, ry * 0.84, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Celebratory golden radial burst on Ending card
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      if (b.age >= b.dur) {
        bursts.splice(i, 1);
        continue;
      }
      const p = b.age / b.dur;
      const u = easeOut(p);
      const fade = (1 - p) * (1 - p);

      const bg = ctx.createRadialGradient(CX, CY, 10, CX, CY, lerp(80, 820, u));
      bg.addColorStop(0, `rgba(255, 229, 163, ${(fade * 0.28).toFixed(3)})`);
      bg.addColorStop(0.38, `rgba(255, 200, 87, ${(fade * 0.16).toFixed(3)})`);
      bg.addColorStop(1, 'rgba(255, 200, 87, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(CX, CY, lerp(80, 820, u), 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = `rgba(255, 200, 87, ${(fade * 0.5).toFixed(3)})`;
      ctx.lineWidth = lerp(3.4, 0.8, u);
      ctx.beginPath();
      ctx.arc(CX, CY, lerp(90, 560, u), 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 229, 163, ${(fade * 0.34).toFixed(3)})`;
      ctx.lineWidth = lerp(2.2, 0.6, u);
      ctx.beginPath();
      ctx.arc(CX, CY, lerp(50, 420, easeOutQuart(p)), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Burst golden sparkles
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.dur) {
        sparks.splice(i, 1);
        continue;
      }
      const p = sp.age / sp.dur;
      const drag = Math.pow(0.96, dt / 16.67);
      sp.vx *= drag;
      sp.vy *= drag;
      sp.x += sp.vx * (dt / 1000);
      sp.y += sp.vy * (dt / 1000) - 8 * (dt / 1000);
      const a = Math.sin(clamp(p / 0.15) * (Math.PI / 2)) * (1 - p);
      const spr = sprites[sp.spriteIdx];
      if (!spr) continue;
      const sz = sp.size * (1 + (1 - p) * 0.6);
      ctx.globalAlpha = clamp(a * 0.9);
      ctx.drawImage(spr, sp.x - sz, sp.y - sz, sz * 2, sz * 2);
    }

    // 5. Drifting lilac/gold stardust motes
    const liftMul = 1 + bloom * 0.45;
    for (const m of motes) {
      m.y -= m.vy * liftMul * (dt / 1000);
      if (m.y < -40) m.y = H + 40;
      const x = m.x + Math.sin(ambientTime * m.swayFreq + m.phase) * m.swayAmp;
      const twinkle = 0.65 + 0.35 * Math.sin(ambientTime * 0.002 + m.phase);
      const spr = bloom > 0.5 && m.spriteIdx === 0 ? sprites[2] : sprites[m.spriteIdx];
      if (!spr) continue;
      ctx.globalAlpha = clamp(m.alpha * twinkle * (1 + bloom * 0.28));
      ctx.drawImage(spr, x - m.size, m.y - m.size, m.size * 2, m.size * 2);
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!isActive() || calm.matches || document.hidden) {
      stopCanvas();
      return;
    }
    const dt = clamp(now - (lastNow || now), 0, 64);
    lastNow = now;
    drawFrame(dt);
    raf = requestAnimationFrame(frame);
  }

  function setStepClasses(visIdx) {
    for (let k = 0; k < steps.length; k++) {
      const el = steps[k];
      const wantCur = visIdx >= 0 && k === visIdx;
      const wantPast = visIdx >= 0 && k < visIdx;
      if (el.classList.contains('is-cur') !== wantCur) el.classList.toggle('is-cur', wantCur);
      if (el.classList.contains('is-past') !== wantPast) el.classList.toggle('is-past', wantPast);
    }
  }

  function status() {
    return {
      ready: Boolean(sec),
      active: isActive(),
      running: raf !== 0,
      state: curState,
      step: curStep,
      totalLines,
      reducedMotion: calm.matches,
    };
  }

  function sync() {
    if (!sec) {
      if (!init()) return status();
    }
    const prevState = curState;
    const prevStep = curStep;

    steps = [...sec.querySelectorAll('.pl-step')].sort(
      (a, b) => Number(a.dataset.fragmentIndex || 0) - Number(b.dataset.fragmentIndex || 0)
    );
    const nonEndCount = steps.filter(el => !el.classList.contains('pl-end')).length;
    totalLines = nonEndCount || 16;

    let visIdx = -1;
    for (let k = 0; k < steps.length; k++) {
      if (steps[k].classList.contains('visible')) visIdx = k;
    }

    syncing = true;
    try {
      setStepClasses(visIdx);

      if (visIdx < 0) {
        curState = 'intro';
        curStep = 0;
        sec.dataset.plState = 'intro';
        sec.dataset.plStep = '0';
        if (progFill) progFill.style.width = '0%';
        if (countEl) countEl.textContent = 'Ready';
        if (labelEl) labelEl.textContent = 'Led by Fahad Hadji Esmael';
        if (hintEl) hintEl.textContent = 'Press \u2192 to begin';
      } else if (steps[visIdx].classList.contains('pl-end')) {
        const stepNum = visIdx + 1;
        curState = 'end';
        curStep = stepNum;
        sec.dataset.plState = 'end';
        sec.dataset.plStep = String(stepNum);
        if (progFill) progFill.style.width = '100%';
        if (countEl) countEl.textContent = 'Done';
        if (labelEl) labelEl.textContent = 'AWS Student Builder Group PUP';
        if (hintEl) hintEl.textContent = 'Press \u2192 for closing';
      } else {
        const lineNum = visIdx + 1;
        curState = 'line';
        curStep = lineNum;
        sec.dataset.plState = 'line';
        sec.dataset.plStep = String(lineNum);
        const pct = Math.min(100, (lineNum / totalLines) * 100).toFixed(2);
        if (progFill) progFill.style.width = `${pct}%`;
        if (countEl) countEl.textContent = `${String(lineNum).padStart(2, '0')} / ${totalLines}`;
        if (labelEl) labelEl.textContent = 'The Pledge';
        if (hintEl) hintEl.textContent = lineNum === totalLines ? 'Press \u2192 to finish' : 'Repeat together';
      }
    } finally {
      if (stepObserver) stepObserver.takeRecords();
      syncing = false;
    }

    if (isActive() && !calm.matches && !document.hidden) {
      startCanvas();
      if (initialized) {
        if (curState === 'end' && prevState !== 'end') {
          triggerBurst();
        } else if (
          curState === 'line' &&
          (prevState === 'intro' || (prevState === 'line' && curStep > prevStep))
        ) {
          triggerWave(curStep === totalLines);
        }
      }
    } else {
      stopCanvas();
    }

    return status();
  }

  function init() {
    if (sec) return true;
    const el = document.getElementById('pledge');
    if (!el) return false;
    sec = el;
    cv = sec.querySelector('.pl-cv');
    progFill = sec.querySelector('.pl-prog-fill');
    countEl = sec.querySelector('.pl-count');
    labelEl = sec.querySelector('.pl-step-label');
    hintEl = sec.querySelector('.pl-role-hint');
    steps = [...sec.querySelectorAll('.pl-step')].sort(
      (a, b) => Number(a.dataset.fragmentIndex || 0) - Number(b.dataset.fragmentIndex || 0)
    );

    if (cv) sizeCanvas();
    buildScene();

    secObserver = new MutationObserver(() => {
      if (isActive() && !calm.matches && !document.hidden) {
        startCanvas();
      } else {
        stopCanvas();
      }
    });
    secObserver.observe(sec, { attributes: true, attributeFilter: ['class'] });

    stepObserver = new MutationObserver(() => {
      if (!syncing) sync();
    });
    for (const step of steps) {
      stepObserver.observe(step, { attributes: true, attributeFilter: ['class'] });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopCanvas();
      else if (isActive() && !calm.matches) startCanvas();
    });
    calm.addEventListener?.('change', () => {
      if (calm.matches) stopCanvas();
      else if (isActive() && !document.hidden) startCanvas();
    });

    sync();
    initialized = true;
    return true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  return { sync, status };
})();
