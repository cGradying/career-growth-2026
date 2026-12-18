// Presenter: scale-to-fit stage, fragments, keys, click, swipe, hash links, notes, preloading, slide changes
// through the sky, per-slide sky moods, live countdowns, the cover's opening, the raffle wheel, and (on this
// computer only) live control from the admin page.
(() => {
  const deck = document.getElementById('deck');
  const slides = [...deck.querySelectorAll(':scope > section')];
  const bar = document.querySelector('#bar i'), count = document.getElementById('count');
  const notes = document.getElementById('notes'), help = document.getElementById('help');
  const hold = document.getElementById('hold'), banner = document.getElementById('banner'), black = document.getElementById('black'), stageMedia = document.getElementById('stage-media');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const qs = new URLSearchParams(location.search);
  // a newer build of the website: picked up quietly on the next slide change (same slide, same live state), so an open
  // tab or the offline copy never stays on an old version
  const BUILD = new URL(document.currentScript?.src || location.href).searchParams.get('v');
  let stale = false;
  const PREVIEW = qs.has('preview'); // the admin's muted mirror
  const STATIC_SLIDE = PREVIEW && qs.has('slide') ? parseInt(qs.get('slide'), 10) : null;
  if (PREVIEW) document.documentElement.classList.add('preview');
  let introTo = -1;
  const PROGRAM = PREVIEW && STATIC_SLIDE === null; // the admin's big preview: it plays the chapter intros too, so it can be screen-shared
  let i = 0, seq = slides.map((_, n) => n), rot = 0, scale = 1, ready = false, editing = false, editKey = null, onTurn = () => {};
  let live = null, report = () => {}, apply = () => {}, prog = null, cur = null;
  let fitTitles = () => {};

  const fit = () => {
    const [w, h] = rot % 180 ? [innerHeight, innerWidth] : [innerWidth, innerHeight];
    scale = Math.min(w / 1920, h / 1080);
    deck.style.transform = `rotate(${rot}deg) scale(${scale})`;
    // how far the window reaches past the 16:9 stage on each side, in stage px: overlays (intro, hold, media) use it to fill the real screen
    deck.style.setProperty('--ex', Math.max(0, (w / scale - 1920) / 2) + 'px'); deck.style.setProperty('--ey', Math.max(0, (h / scale - 1080) / 2) + 'px');
  };
  addEventListener('resize', () => {
    fit();
    if (typeof Ribbons !== 'undefined' && slides[i]) Ribbons.measure(slides[i]);
  }); fit();
  document.fonts?.ready.then(() => {
    if (typeof Ribbons !== 'undefined' && slides[i]) Ribbons.measure(slides[i]);
  });
  addEventListener('load', () => {
    if (typeof Ribbons !== 'undefined' && slides[i]) Ribbons.measure(slides[i]);
  });

  // fragments: numbered ones first (lowest first), then file order; one number is one click
  const idx = f => (f.dataset.fragmentIndex === undefined ? Infinity : +f.dataset.fragmentIndex);
  const frags = n => [...slides[n].querySelectorAll('.fragment')].map((f, k) => [f, k]).sort((a, b) => idx(a[0]) - idx(b[0]) || a[1] - b[1]).map(a => a[0]);
  const step = (list, f) => (idx(f) === Infinity ? [f] : list.filter(x => idx(x) === idx(f)));
  const preload = n => { for (const k of [after(n), after(after(n) ?? n)]) if (k !== undefined) slides[k].querySelectorAll('img').forEach(im => { if (!im.complete) im.loading = 'eager'; }); };
  // the run of show decides what comes next; a slide dropped from it still steps on by deck order
  const after = n => { const p = seq.indexOf(n); return p >= 0 ? seq[p + 1] : seq.find(k => k > n); };
  const before = n => { const p = seq.indexOf(n); return p >= 0 ? seq[p - 1] : seq.findLast(k => k < n); };

  const intro = () => typeof Chapter !== 'undefined' && Chapter.busy;
  function show(n, revealAll = false, fromIntro = false) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    if (intro() && !fromIntro) Chapter.skip(); // a jump during a chapter intro lands the intro first
    if (ready && n === i) return; // already here: keep its reveal state and running clocks
    if (stale && ready && !editing) { history.replaceState(null, '', `#${n + 1}`); location.reload(); return; }
    const turn = () => {
      slides[i].classList.remove('on');
      i = n;
      cancelPixelSwap(slides[i]);
      frags(i).forEach(f => { f.classList.toggle('visible', revealAll); if (!revealAll) delete f.dataset.end; });
      if (slides[i].matches('.madgab')) slides[i].classList.toggle('revealed', revealAll);
      slides[i].classList.add('on');
      fitSide(slides[i]);
      // a slide's own timer (Last Call) starts the moment the slide appears, however you got there; T or the admin restarts it
      slides[i].querySelectorAll('.clock[data-secs]').forEach(x => { x.dataset.end = Date.now() + x.dataset.secs * 1000; });
      fitTitles(slides[i]);
      document.documentElement.dataset.mood = (cur?.sky?.mood && cur.sky.mood !== 'auto') ? cur.sky.mood : (slides[i].dataset.mood || 'mid');
      document.documentElement.dataset.scene = (cur?.sky?.scene && cur.sky.scene !== 'auto') ? cur.sky.scene : (slides[i].dataset.scene || 'parol');
      slides[i].querySelectorAll('img').forEach(im => { im.loading = 'eager'; });
      // the cover plays its 20 s opening when you step forward onto it (opening.js); going back shows it finished (after the mood: it measures the sky)
      if (typeof Opening !== 'undefined') { if (slides[i].matches('.cover') && !revealAll && !calm.matches) Opening.play(slides[i]); else Opening.stop(); }
      if (typeof Egress !== 'undefined') { if (slides[i].matches('.close')) Egress.play(slides[i]); else Egress.stop(); }
      if (typeof Ribbons !== 'undefined') {
        if (!slides[i].matches('.close') && slides[i].querySelector('.tier, .logos .rb')) Ribbons.play(slides[i]);
        else if (!slides[i].matches('.close')) Ribbons.stop();
      }
      const p = seq.indexOf(i) + 1;
      bar.style.width = `${(Math.max(p, 1) / seq.length) * 100}%`;
      count.textContent = p ? `${p} / ${seq.length}` : `${i + 1} · off the run`;
      history.replaceState(null, '', `#${i + 1}`);
      renderNotes(); preload(i); wake(); arrive(slides[i]); onTurn(); report();
    };
    // stepping forward into a new part of the day plays that chapter's intro (chapters.js); it calls turn() mid-way
    if (ready && !revealAll && !PREVIEW && !editing && n > i && !calm.matches && !black.classList.contains('on')
      && typeof Chapter !== 'undefined' && slides[n].dataset.chapter !== slides[i].dataset.chapter) {
      live?.send({ t: 'chapter', n }); // the admin's big preview plays it too, even when this window is covered by the admin
      // a hidden deck lands on the slide at once; its timed intro would only play late and half-done
      if (!document.hidden) { if (typeof Opening !== 'undefined') Opening.stop(); return Chapter.enter(slides[n], turn); }
    }
    // the old slide dissolves into the sky and the new one condenses out of it; openers bloom
    // the cover's opening is its own transition: no snapshot dissolve on top of its first frames
    if (!ready || PREVIEW || calm.matches || black.classList.contains('on') || !document.startViewTransition || (slides[n].matches('.cover') && n > i)) return turn();
    const root = document.documentElement, s = slides[n];
    root.dataset.dir = n > i ? 'fwd' : 'back';
    root.dataset.vt = s.matches('.cover, .soon, .close') ? 'bloom' : s.dataset.transition === 'none' ? 'none' : 'fade';
    document.startViewTransition(turn).ready.catch(() => {}); // a fast click skips the previous change: fine
  }
  // ---------- Mad Gab pixel-box dissolve: glowing blue sparks turning purple or white ----------
  const PX_BLUES = [[56, 230, 255], [66, 177, 255], [122, 216, 255]];
  const PX_PURPLES = [[60, 9, 108], [90, 24, 154], [123, 44, 191], [157, 78, 221], [199, 125, 255]];
  const PX_WHITES = [[244, 236, 255], [255, 255, 255]];
  const mixRgb = (a, b, t) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
  const pxActive = new WeakMap();
  function cancelPixelSwap(sec) {
    const job = pxActive.get(sec);
    if (!job) return;
    cancelAnimationFrame(job.raf);
    clearTimeout(job.swapT);
    job.cv.remove();
    sec.classList.remove('swapping', 'swap-show-back');
    pxActive.delete(sec);
  }
  function pixelSwapCard(sec, toReveal, silent = false) {
    if (!sec || !sec.matches('.madgab')) return;
    const card = sec.querySelector('.card'), back = sec.querySelector('.back');
    if (!card || !back) return;
    cancelPixelSwap(sec);
    if (calm.matches || document.hidden || !ready) {
      back.classList.toggle('visible', toReveal);
      sec.classList.toggle('revealed', toReveal);
      return;
    }
    const cv = document.createElement('canvas');
    cv.className = 'px-wipe';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = card.clientWidth || 1400, H = card.clientHeight || 600;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d');
    if (!g) {
      back.classList.toggle('visible', toReveal);
      sec.classList.toggle('revealed', toReveal);
      return;
    }
    g.scale(dpr, dpr);
    card.append(cv);
    back.dataset.pxTarget = toReveal ? '1' : '0';
    sec.classList.add('swapping');
    sec.classList.toggle('swap-show-back', !toReveal);

    const COLS = 20, ROWS = 9;
    const cw = W / COLS, ch = H / ROWS;
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const wave = toReveal
          ? (c / (COLS - 1)) * 0.62 + (r / (ROWS - 1)) * 0.38
          : ((COLS - 1 - c) / (COLS - 1)) * 0.62 + (r / (ROWS - 1)) * 0.38;
        const fadeWave = toReveal
          ? (c / (COLS - 1)) * 0.55 + ((ROWS - 1 - r) / (ROWS - 1)) * 0.45
          : ((COLS - 1 - c) / (COLS - 1)) * 0.55 + ((ROWS - 1 - r) / (ROWS - 1)) * 0.45;
        const rnd = Math.random(), rnd2 = Math.random();
        // Phase 1 covers 100% by p=0.43 glowing blue; shifts to purple/white across swap; dissolves 0.50->1.00
        const inDelay = wave * 0.18 + rnd * 0.14;
        const outStart = 0.52 + fadeWave * 0.18 + rnd2 * 0.14;
        const blue = PX_BLUES[Math.floor(Math.random() * PX_BLUES.length)];
        const target = rnd > 0.68
          ? PX_WHITES[Math.floor(Math.random() * PX_WHITES.length)]
          : PX_PURPLES[Math.floor(Math.random() * PX_PURPLES.length)];
        cells.push({ x: c * cw, y: r * ch, inDelay, outStart, blue, target });
      }
    }
    const TOTAL_MS = 1160;
    const SWAP_AT = 0.47;
    let swapped = false;
    const t0 = performance.now();
    const job = { raf: 0, swapT: 0, cv };
    pxActive.set(sec, job);

    const commitFace = () => {
      if (swapped) return;
      swapped = true;
      delete back.dataset.pxTarget;
      back.classList.toggle('visible', toReveal);
      sec.classList.toggle('revealed', toReveal);
      sec.classList.toggle('swap-show-back', toReveal);
      if (!silent && toReveal && sec.classList.contains('on')) tone(988, 0.25, 0.06, 'sine');
    };

    const draw = now => {
      const p = Math.min(1, (now - t0) / TOTAL_MS);
      if (p >= SWAP_AT && !swapped) commitFace();
      g.clearRect(0, 0, W, H);
      for (let k = 0; k < cells.length; k++) {
        const cell = cells[k];
        const inEnd = cell.inDelay + 0.11;
        const outEnd = cell.outStart + 0.16;
        let a = 0, scale = 1;
        if (p < cell.inDelay) continue;
        if (p <= inEnd) {
          const u = (p - cell.inDelay) / 0.11;
          a = Math.min(1, u * 1.45);
          scale = 0.62 + 0.38 * u;
        } else if (p < cell.outStart) {
          a = 1;
        } else if (p <= outEnd) {
          const u = (p - cell.outStart) / 0.16;
          a = 1 - u * u;
          scale = 1 - 0.36 * u;
        } else continue;

        // Every box arrives glowing electric blue, then morphs smoothly into brand purple or crisp white
        const rawT = Math.max(0, Math.min(1, (p - (inEnd - 0.01)) / 0.22));
        const shift = rawT * rawT * (3 - 2 * rawT);
        const padX = (cw * (1 - scale)) / 2;
        const padY = (ch * (1 - scale)) / 2;
        const rx = cell.x + padX - 0.5, ry = cell.y + padY - 0.5;
        const rw = cw * scale + 1, rh = ch * scale + 1;

        if (shift < 0.72) {
          g.globalAlpha = a * (1 - shift / 0.72) * 0.34;
          g.fillStyle = `rgb(${cell.blue[0]},${cell.blue[1]},${cell.blue[2]})`;
          g.fillRect(rx - 5, ry - 5, rw + 10, rh + 10);
        }
        g.globalAlpha = a;
        g.fillStyle = mixRgb(cell.blue, cell.target, shift);
        g.fillRect(rx, ry, rw, rh);
      }
      g.globalAlpha = 1;
      if (p < 1) {
        job.raf = requestAnimationFrame(draw);
      } else {
        commitFace();
        cancelPixelSwap(sec);
      }
    };
    job.raf = requestAnimationFrame(draw);
    // Safety fallback in case a tab stalls mid-flight
    job.swapT = setTimeout(() => { commitFace(); cancelPixelSwap(sec); }, TOTAL_MS + 250);
  }

  function next() {
    if (intro()) return Chapter.skip(); // the presenter's next click skips the intro straight to the slide
    const list = frags(i), f = list.find(x => !x.classList.contains('visible'));
    if (!f) { const k = after(i); return k === undefined ? undefined : show(k); }
    const g = step(list, f).filter(x => !x.classList.contains('visible'));
    if (slides[i].matches('.madgab') && g.some(x => x.matches('.back'))) {
      pixelSwapCard(slides[i], true);
      report();
      return;
    }
    g.forEach(x => x.classList.add('visible'));
    for (const x of g) {
      if (x.matches('.back')) tone(988, 0.25, 0.06, 'sine');
      if (x.matches('.clock[data-secs]')) { x.dataset.end = Date.now() + x.dataset.secs * 1000; paintClocks(); }
    }
    report();
  }
  function prev() {
    if (intro()) return Chapter.skip();
    const list = frags(i), v = list.filter(x => x.classList.contains('visible'));
    if (!v.length) { const k = before(i); return k === undefined ? undefined : show(k, true); }
    const g = step(list, v.at(-1));
    if (slides[i].matches('.madgab') && g.some(x => x.matches('.back'))) {
      pixelSwapCard(slides[i], false);
      report();
      return;
    }
    g.forEach(x => { x.classList.remove('visible'); delete x.dataset.end; });
    report();
  }
  // T: run this slide's timer again from the top (the Mad Gab bar, the last-call clock)
  function restartTimer() {
    const s = slides[i];
    s.querySelectorAll('.tbar i').forEach(x => { x.style.animation = 'none'; void x.offsetWidth; x.style.animation = ''; });
    s.querySelectorAll('.clock[data-secs]').forEach(x => { x.dataset.end = Date.now() + x.dataset.secs * 1000; });
    paintClocks();
  }

  // sound: short synth tones, muted in the preview and with M
  let ac = null, muted = PREVIEW;
  if (typeof Chapter !== 'undefined') Chapter.init({ tone: (...a) => tone(...a) });
  // the audio engine is created on the presenter's first key or click, never in the middle of a chapter intro
  // the audio engine takes ~190 ms to create: build it while the page is idle, and only wake it (instant) on the first press
  (window.requestIdleCallback || setTimeout)(() => { try { ac ??= new AudioContext(); } catch {} }, { timeout: 4000 });
  const warm = () => { try { ac?.state === 'suspended' && ac.resume(); } catch {} };
  addEventListener('pointerdown', warm, { once: true }); addEventListener('keydown', warm, { once: true });
  function tone(hz, secs, vol = 0.08, type = 'square') {
    if (muted) return;
    ac ??= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.value = hz;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + secs);
  }

  // a long prize or winner name shrinks to fit the raffle slide instead of running off it (stage px, before the scale)
  function fitSide(sec) {
    const side = sec?.matches('.raffle') && sec.querySelector('.side'); if (!side || !side.offsetHeight) return;
    const els = [side.querySelector('.wn'), side.querySelector('.prize')], min = e => (e.matches('.wn') ? 54 : 34);
    els.forEach(e => { e.style.fontSize = ''; });
    for (let k = 0; k < 40 && side.offsetHeight > 940; k++) {
      const e = els.find(e => parseFloat(getComputedStyle(e).fontSize) > min(e)); if (!e) break;
      e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) - 4 + 'px';
    }
  }

  // ---------- clocks: countdowns to a segment's live start time, and click-started timers ----------
  const startOf = id => {
    const g = prog?.segments.find(x => x.id === id); if (!g) return null;
    return cur ? Live.times(prog, cur, g)[0] : g.start;
  };
  const fmt = secs => {
    secs = Math.max(0, Math.ceil(secs));
    const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), x = String(secs % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
  function paintClocks() {
    // venue time (Manila) on the event's own date: the day before, it counts the hours to the start; on the day, to the minute
    const s = slides[i], now = Live.nowSec() - Live.daysTo(prog?.date) * 86400;
    s.querySelectorAll('[data-count-to]').forEach(el => {
      const t = startOf(el.dataset.countTo); if (!t) return;
      const left = Live.min(t) * 60 - now;
      el.textContent = left < -3600 ? Live.clock(t).join(' ') : fmt(left); el.classList.toggle('last', left < 60 && left > -3600);
    });
    s.querySelectorAll('.clock[data-secs]').forEach(el => {
      const left = el.dataset.end ? (el.dataset.end - Date.now()) / 1000 : +el.dataset.secs;
      const was = el.textContent; el.textContent = fmt(left); el.classList.toggle('last', left < 30);
      if (el.dataset.end && left <= 0 && was !== '0:00') { tone(220, 0.7, 0.1, 'sawtooth'); tone(330, 0.7, 0.08, 'sawtooth'); }
    });
  }
  setInterval(paintClocks, 250);
  const checkVersion = () => fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => {
    if (!j || !BUILD || String(j.v) === BUILD) return;
    stale = true; if (PREVIEW) location.reload(); // the admin's muted mirrors just reload
  }).catch(() => {});
  setTimeout(checkVersion, 4000); setInterval(checkVersion, 60000);

  // in the background: keep the screen awake while the deck shows, and catch up the moment it is visible again
  // (browsers stop animation frames and slow timers for hidden pages; clocks count from real time, so a repaint is enough)
  let screenLock = null;
  const stayAwake = async () => { if (PREVIEW || !('wakeLock' in navigator) || document.hidden || screenLock) return; try { screenLock = await navigator.wakeLock.request('screen'); screenLock.addEventListener('release', () => { screenLock = null; }); } catch {} };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (intro()) Chapter.skip(); // an intro caught mid-way lands on its slide
    paintClocks(); if (cur) apply(cur); stayAwake();
  });
  if ('serviceWorker' in navigator && !PREVIEW && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname)))
    navigator.serviceWorker.register('sw.js').catch(() => {}); // offline copy after one load
  addEventListener('pointerdown', stayAwake); addEventListener('keydown', stayAwake); stayAwake();

  // ---------- raffle wheel: the winner is picked first, fairly; the spin only shows it ----------
  let spinning = false;
  const pool = () => (cur ? Live.pool(cur) : []);
  function paintWheel(sec, keepWinner = false) {
    const cv = sec.querySelector('.wheel canvas'); if (!cv || typeof Wheel === 'undefined' || spinning) return;
    const names = pool();
    Wheel.draw(cv, names);
    // the room only ever sees a real count; setup hints live in the admin, never on the projector
    sec.querySelector('.entries').textContent = names.length ? `${names.length} ${names.length === 1 ? 'entry' : 'entries'} in the draw` : '';
    if (!keepWinner) sec.querySelector('.winner').classList.remove('on');
  }
  function spin(forced) {
    const sec = slides[i], cv = sec.querySelector('.wheel canvas');
    if (!cv || spinning || typeof Wheel === 'undefined') return;
    const names = pool(); if (!names.length) return;
    const k = forced === undefined ? Wheel.pick(names.length) : forced, who = names[k];
    Wheel.draw(cv, names);
    spinning = true;
    sec.querySelector('.winner').classList.remove('on');
    const ms = Wheel.spinTo(cv, k, names.length, calm.matches);
    const ticks = setInterval(() => tone(1200, 0.03, 0.03), 140);
    setTimeout(() => {
      clearInterval(ticks); spinning = false;
      const w = sec.querySelector('.winner'); w.querySelector('.wn').textContent = who; w.classList.add('on'); fitSide(sec);
      if (sec.classList.contains('on')) {
        const r = w.getBoundingClientRect(); if (typeof Sky !== 'undefined') Sky.burst(r.left + r.width / 2, r.top, 160);
        [784, 988, 1175, 1568].forEach((hz, n) => setTimeout(() => tone(hz, 0.4, 0.05, 'triangle'), n * 110));
      }
      if (forced === undefined && live) apply(live.save({ ...cur, raffle: { ...cur.raffle, drawn: [...cur.raffle.drawn, who] } }), true);
      paintWheel(sec, true);
      const left = pool().length; sec.querySelector('.entries').textContent = `${left} ${left === 1 ? 'entry' : 'entries'} left in the draw`;
    }, ms);
  }

  // what a slide does when it arrives
  function arrive(sec) {
    paintClocks();
    if (sec.matches('.raffle')) paintWheel(sec);
  }

  function renderNotes() {
    if (notes.hidden) return;
    const a = slides[i].querySelector('aside');
    notes.innerHTML = `<b>Notes · ${i + 1}</b>`; notes.append(a ? a.textContent : '—');
  }
  const blackout = on => { black.classList.toggle('on', on); };

  addEventListener('keydown', e => {
    if (PREVIEW) return;
    if (document.activeElement?.isContentEditable || editKey?.(e)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return; // let a focused button press itself
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(k)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); prev(); }
    else if (k === 'Home') show(seq[0] ?? 0);
    else if (k === 'End') show(seq.at(-1) ?? slides.length - 1, true);
    else if (k === 'f' || k === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    else if (k === 'n' || k === 'N') { notes.hidden = !notes.hidden; renderNotes(); }
    else if (k === 'b' || k === 'B' || k === '.') blackout(!black.classList.contains('on'));
    else if (k === '?' || k === 'h') help.hidden = !help.hidden;
    else if (k === 't' || k === 'T') restartTimer();
    else if (k === 's' || k === 'S') spin();
    else if (k === 'm' || k === 'M') { muted = !muted; report(); }
    else if (k === 'Escape') { notes.hidden = true; help.hidden = true; }
  });

  // click / tap: left third goes back, the rest goes forward; the wheel's hub spins
  addEventListener('click', e => {
    if (PREVIEW || editing) return;
    if (e.target.closest('.hub')) { e.target.closest('.hub').blur(); return spin(); }
    if (e.target.closest('a,button,#notes,#help,#edbar')) return;
    e.clientX < innerWidth / 3 ? prev() : next();
  });
  deck.querySelectorAll('.hub').forEach(h => h.addEventListener('mousedown', e => e.preventDefault()));
  let x0 = null, y0 = null;
  addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); dx < 0 ? next() : prev(); }
  });

  // counter and cursor show on activity, then hide
  let t;
  function wake() { document.body.classList.add('awake'); document.body.classList.remove('idle'); clearTimeout(t); t = setTimeout(() => document.body.classList.replace('awake', 'idle'), 2200); }
  addEventListener('mousemove', wake);
  addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== i) show(n - 1); });

  // ---------- run of show for every copy; live control only when served from this computer (build/present.py) ----------
  // show control runs on this laptop, or on the hosted presenter deck at /show/ (behind the login); never on the public /
  const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.pathname.startsWith('/show/');
  fetch('program.json').then(r => r.json()).then(p => {
    prog = p; paintClocks();
    if (!LOCAL || typeof Live === 'undefined') return;
    const defaults = new Map([...deck.querySelectorAll('[data-edit]')].map(el => [el, el.textContent]));
    let tick = null, lastAssetVer = -1, mediaUrl = null, mediaActiveKey = '';
    const assetUrls = new Map();
    async function syncStageMedia(s) {
      if (!stageMedia || !Live.media) return;
      const m = s.media || { on: false, id: '', caption: '', fit: 'contain' };
      const im = stageMedia.querySelector('img'), cap = stageMedia.querySelector('figcaption');
      if (!m.on || !m.id) {
        stageMedia.classList.remove('on', 'fit-cover');
        deck.classList.remove('media-on');
        if (mediaUrl) { URL.revokeObjectURL(mediaUrl); mediaUrl = null; mediaActiveKey = ''; }
        im.removeAttribute('src');
        cap.textContent = '';
        return;
      }
      const list = await Live.media.list();
      const rec = list[m.id];
      if (!rec) {
        stageMedia.classList.remove('on', 'fit-cover');
        deck.classList.remove('media-on');
        return;
      }
      const key = `${m.id}:${rec.updated}`;
      if (key !== mediaActiveKey) {
        if (mediaUrl) URL.revokeObjectURL(mediaUrl);
        mediaUrl = URL.createObjectURL(rec.blob);
        mediaActiveKey = key;
        im.src = mediaUrl;
      }
      cap.textContent = m.caption || '';
      stageMedia.classList.toggle('fit-cover', m.fit === 'cover');
      stageMedia.classList.add('on');
      deck.classList.add('media-on');
    }
    const SKY_BG = { 'aurora-blue': ['.sk-aur.a'], 'aurora-pink': ['.sk-aur.b'], pines: ['.sk-pines'], 'snow-hills': ['.sk-hills'], stars: ['.sk-stars'], grain: ['.sk-grain'] };
    async function syncAssets() {
      if (!Live.assets) return;
      const list = await Live.assets.list();
      for (const [k, u] of assetUrls) {
        if (!list[k]) { URL.revokeObjectURL(u); assetUrls.delete(k); }
      }
      const resolved = {};
      for (const [k, rec] of Object.entries(list)) {
        if (assetUrls.has(k)) URL.revokeObjectURL(assetUrls.get(k));
        const url = URL.createObjectURL(rec.blob);
        assetUrls.set(k, url);
        resolved[k] = url;
      }
      deck.querySelectorAll('img[src], img[data-orig-src]').forEach(im => {
        if (!im.dataset.origSrc) im.dataset.origSrc = im.getAttribute('src') || '';
        const m = /^assets\/([a-z0-9-]+)\.webp$/.exec(im.dataset.origSrc);
        if (!m) return;
        const target = resolved[m[1]] || im.dataset.origSrc;
        if (im.getAttribute('src') !== target) im.setAttribute('src', target);
      });
      for (const [key, sels] of Object.entries(SKY_BG)) {
        for (const sel of sels) {
          document.querySelectorAll(sel).forEach(el => {
            el.style.backgroundImage = resolved[key] ? `url("${resolved[key]}")` : '';
          });
        }
      }
    }
    const me = crypto.randomUUID();
    apply = (s, own = false) => {
      const was = cur; cur = s; layout(s);
      seq = Live.seq(prog, s);
      if (!seq.length) seq = slides.map((_, n) => n);
      for (const [el, d] of defaults) el.textContent = Object.hasOwn(s.edits, el.dataset.edit) ? s.edits[el.dataset.edit] : d;
      fitSide(slides[i]);
      for (const g of prog.segments) {
        const [a, b] = Live.times(prog, s, g), [c, ap] = Live.clock(a);
        deck.querySelectorAll(`[data-seg-time="${g.id}"]`).forEach(el => { el.textContent = Live.range(a, b); });
        deck.querySelectorAll(`[data-seg-start="${g.id}"]`).forEach(el => { el.textContent = `${c} ${ap}`; });
      }
      const sky = s.sky || { mood: 'auto', snow: 100, speed: 100, aurora: 50, glow: 100, calm: false };
      const root = document.documentElement;
      root.dataset.mood = sky.mood !== 'auto' ? sky.mood : (slides[i].dataset.mood || 'mid');
      root.dataset.scene = sky.scene && sky.scene !== 'auto' ? sky.scene : (slides[i].dataset.scene || 'parol');
      root.dataset.skyCalm = sky.calm ? 'true' : 'false';
      const locked = sky.aurora !== 50;
      root.dataset.skyLock = locked ? 'true' : 'false';
      if (locked) {
        const t = sky.aurora / 100;
        root.style.setProperty('--sky-aur-a', String(Math.round((1 - t * 0.72) * 100) / 100));
        root.style.setProperty('--sky-aur-b', String(Math.round((0.18 + t * 0.82) * 100) / 100));
      } else {
        root.style.removeProperty('--sky-aur-a');
        root.style.removeProperty('--sky-aur-b');
      }
      root.style.setProperty('--sky-glow', String(Math.round(sky.glow) / 100));
      if (typeof Sky !== 'undefined' && Sky.configure) Sky.configure(sky);
      if (s.assetVer !== lastAssetVer) { lastAssetVer = s.assetVer; syncAssets(); }
      syncStageMedia(s);
      hold.querySelector('.ht').textContent = s.hold.title || 'Starting soon';
      hold.querySelector('.hm').textContent = s.hold.msg;
      hold.classList.toggle('on', s.hold.on);
      deck.classList.toggle('held', s.hold.on);
      clearInterval(tick);
      const until = hold.querySelector('.hu');
      const paint = () => {
        if (!s.hold.until) { until.textContent = ''; return; }
        const left = Math.max(0, Math.ceil(Live.min(s.hold.until) * 60 - Live.nowSec()));
        const [c, ap] = Live.clock(s.hold.until);
        until.textContent = left > 0 && left < 6 * 3600 ? `Back at ${c} ${ap} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `Back at ${c} ${ap}`;
      };
      paint(); if (s.hold.on && s.hold.until) tick = setInterval(paint, 1000);
      banner.querySelector('p').textContent = s.banner.text;
      banner.classList.toggle('bar', s.bannerStyle === 'bar');
      banner.classList.toggle('on', s.banner.on && !!s.banner.text);
      blackout(s.black);
      if (rot !== s.rot) { rot = s.rot; fit(); }
      count.textContent = `${seq.indexOf(i) + 1 || i + 1} / ${seq.length}`;
      deck.querySelectorAll('.qr-frame').forEach(f => {
        const im = f.querySelector('.qr');
        const src = s.qr || im.dataset.default || '';
        f.classList.toggle('has', !!src);
        if (src) { if (im.getAttribute('src') !== src) im.src = src; } else im.removeAttribute('src');
      });
      // raffle: the mirror replays a new draw; everyone repaints the wheel when the entries change
      const sec = slides[i];
      if (sec.matches('.raffle') && !own) {
        const drew = was && s.raffle.drawn.length === was.raffle.drawn.length + 1;
        if (PREVIEW && drew) {
          const k = Live.pool(was).indexOf(s.raffle.drawn.at(-1));
          if (k >= 0) { cur = was; spin(k); cur = s; }
        } else if (!drew) paintWheel(sec, true);
      }
      paintClocks();
    };

    // ---------- edit mode (E or the admin): drag to move, scroll to resize, double-click text to rewrite,
    // Delete hides, Cmd/Ctrl+Z undoes. Changes are saved per piece as {x, y, k, text, hide} in the live state.
    const edbar = document.getElementById('edbar'), base = new Map(), touched = new Set(), undo = [];
    let sel = null, drag = null, wheelT = null;
    const keyOf = el => { const q = []; for (let e = el; e.tagName !== 'SECTION'; e = e.parentElement) q.unshift([...e.parentElement.children].indexOf(e)); return `${el.closest('section').id}|${q.join('/')}`; };
    const byKey = k => { const [sid, path] = k.split('|'); let e = slides.find(s => s.id === sid); for (const n of path.split('/')) e = e?.children[+n]; return e; };
    const leaf = el => el.textContent.trim() && [...el.childNodes].every(n => n.nodeType === 3);
    const piece = tg => {
      if (!tg.closest('section.on') || tg.closest('aside, #hold, #banner')) return null;
      return tg.closest('.card, .portrait, .qr-frame, .wheel, .logos, .glass, .gift, .orb, .pile, .dots, .rules, .disp, .mark, .alf')
        ?? tg.closest('img, svg, p, h1, h2, h3, li');
    };
    // display titles (.disp) are one span per letter: a text edit rebuilds the letters (a new line per \n) and shrinks to fit
    const keepDisp = el => { if (!base.has(el)) base.set(el, { nodes: [...el.childNodes].map(n => n.cloneNode(true)), label: el.getAttribute('aria-label'), fs: el.style.fontSize }); };
    const fitDisp = el => {
      const b = base.get(el); if (!b || !el.offsetWidth) return;
      el.style.fontSize = b.fs; const max = el.parentElement.clientWidth;
      if (el.scrollWidth > max + 2) el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * max / el.scrollWidth) + 'px';
    };
    const setDisp = (el, text) => {
      keepDisp(el); let n = 0;
      const wrap = document.createElement('span'); wrap.setAttribute('aria-hidden', 'true');
      text.split('\n').forEach((line, li) => {
        if (li) wrap.append(document.createElement('br'));
        line.split(/\s+/).filter(Boolean).forEach((w, wi) => {
          if (wi) { const sp = document.createElement('span'); sp.className = 'sp'; sp.textContent = ' '; wrap.append(sp); }
          const ws = document.createElement('span'); ws.className = 'w';
          for (const ch of w) { const l = document.createElement('span'); l.className = 'l'; l.style.setProperty('--i', n++); l.textContent = ch; ws.append(l); }
          wrap.append(ws);
        });
      });
      el.replaceChildren(wrap); el.setAttribute('aria-label', text.replace(/\s+/g, ' ').trim()); el.dataset.ed = '';
      fitDisp(el);
    };
    const restore = el => {
      const b = base.get(el); if (b === undefined) return;
      if (el.matches('.disp')) { el.replaceChildren(...b.nodes.map(n => n.cloneNode(true))); el.setAttribute('aria-label', b.label); el.style.fontSize = b.fs; delete el.dataset.ed; }
      else el.textContent = b;
    };
    fitTitles = sec => sec.querySelectorAll('.disp[data-ed]').forEach(fitDisp);
    function layout(s) {
      for (const el of touched) { el.style.translate = ''; el.style.scale = ''; el.classList.remove('ed-hide'); restore(el); }
      touched.clear();
      for (const [k, v] of Object.entries(s.layout)) {
        const el = byKey(k); if (!el) continue;
        touched.add(el);
        if (v.x || v.y) el.style.translate = `${v.x}px ${v.y}px`;
        if (v.k !== 1) el.style.scale = v.k;
        if (v.hide) el.classList.add('ed-hide');
        if (typeof v.text === 'string' && v.text.trim()) {
          if (el.matches('.disp')) setDisp(el, v.text);
          else if (leaf(el)) { if (!base.has(el)) base.set(el, el.textContent); el.textContent = v.text; }
        }
      }
    }
    const save = (nxt, push = true) => { if (push) { undo.push(cur.layout); if (undo.length > 60) undo.shift(); } apply(live.save(nxt)); };
    const setLay = (el, patch) => {
      const k = keyOf(el), v = { x: 0, y: 0, k: 1, ...cur.layout[k], ...patch }, lay = { ...cur.layout, [k]: v };
      if (!v.x && !v.y && v.k === 1 && v.text === undefined && !v.hide) delete lay[k];
      save({ ...cur, layout: lay });
    };
    const select = el => { sel?.classList.remove('ed-sel'); sel = el; sel?.classList.add('ed-sel'); };
    function edit(on) {
      editing = on; document.body.classList.toggle('editing', on); edbar.hidden = !on;
      if (!on) { select(null); document.activeElement?.blur(); }
      report();
    }
    onTurn = () => select(null);
    const toStage = (dx, dy) => { const r = -rot * Math.PI / 180; return [(dx * Math.cos(r) - dy * Math.sin(r)) / scale, (dx * Math.sin(r) + dy * Math.cos(r)) / scale]; };
    deck.addEventListener('pointerdown', e => {
      if (!editing || e.button !== 0 || e.target.isContentEditable) return;
      const el = piece(e.target); select(el); if (!el) return;
      e.preventDefault();
      const v = cur.layout[keyOf(el)] ?? { x: 0, y: 0 };
      drag = { el, x0: e.clientX, y0: e.clientY, x: v.x, y: v.y, nx: v.x, ny: v.y, moved: false };
      el.setPointerCapture(e.pointerId);
    });
    deck.addEventListener('pointermove', e => {
      if (!drag) return;
      const [dx, dy] = toStage(e.clientX - drag.x0, e.clientY - drag.y0);
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true; drag.nx = Math.round(drag.x + dx); drag.ny = Math.round(drag.y + dy);
      drag.el.style.translate = `${drag.nx}px ${drag.ny}px`;
    });
    const drop = () => { if (drag?.moved) setLay(drag.el, { x: drag.nx, y: drag.ny }); drag = null; };
    deck.addEventListener('pointerup', drop); deck.addEventListener('pointercancel', drop);
    deck.addEventListener('wheel', e => {
      if (!editing) return;
      const el = sel ?? piece(e.target); if (!el) return;
      e.preventDefault(); select(el);
      const k = Math.min(4, Math.max(0.2, (parseFloat(el.style.scale) || 1) * Math.exp(-e.deltaY * 0.0015)));
      el.style.scale = k;
      clearTimeout(wheelT); wheelT = setTimeout(() => setLay(el, { k: Math.round(k * 100) / 100 }), 250);
    }, { passive: false });
    deck.addEventListener('dblclick', e => {
      if (!editing) return;
      const el = e.target.closest('p, h2, h3, li, span');
      if (!el || !leaf(el) || !el.closest('section.on') || el.closest('[data-seg-time], [data-seg-start], [data-count-to], [data-edit], .clock, aside')) return;
      if (!base.has(el)) base.set(el, el.textContent);
      try { el.contentEditable = 'plaintext-only'; } catch { el.contentEditable = 'true'; }
      el.focus(); getSelection().selectAllChildren(el);
      const finish = keep => {
        el.removeEventListener('blur', onBlur); el.removeEventListener('keydown', onKey); el.contentEditable = 'false';
        const prior = cur.layout[keyOf(el)]?.text ?? base.get(el), txt = el.textContent.replace(/\s+/g, ' ').trim().slice(0, 600);
        if (!keep || !txt || txt === prior) { el.textContent = prior; return; }
        setLay(el, { text: txt === base.get(el) ? undefined : txt });
      };
      const onBlur = () => finish(true);
      const onKey = ev => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); el.blur(); } else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); } };
      el.addEventListener('blur', onBlur); el.addEventListener('keydown', onKey);
    });
    const resetSlide = () => { const q = `${slides[i].id}|`; save({ ...cur, layout: Object.fromEntries(Object.entries(cur.layout).filter(([k]) => !k.startsWith(q))) }); };
    editKey = e => {
      const k = e.key;
      if (!editing) { if ((k === 'e' || k === 'E') && !e.metaKey && !e.ctrlKey && !e.altKey) { edit(true); return true; } return false; }
      if ((e.metaKey || e.ctrlKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); if (undo.length) save({ ...cur, layout: undo.pop() }, false); return true; }
      if (k === 'Escape' || k === 'e' || k === 'E') { if (sel && k === 'Escape') select(null); else edit(false); return true; }
      if (!sel) return false;
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); setLay(sel, { hide: !sel.classList.contains('ed-hide') }); return true; }
      const st = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[k];
      if (d) { e.preventDefault(); const v = cur.layout[keyOf(sel)] ?? { x: 0, y: 0 }; setLay(sel, { x: v.x + d[0], y: v.y + d[1] }); return true; }
      return false;
    };
    edbar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ed === 'undo' && undo.length) save({ ...cur, layout: undo.pop() }, false);
      else if (b.dataset.ed === 'reset') resetSlide();
      else if (b.dataset.ed === 'done') edit(false);
    });
    // the mirror follows the presenter's position, step for step, and never reports or obeys commands
    const mirror = m => {
      if (STATIC_SLIDE !== null && Number.isInteger(STATIC_SLIDE)) return;
      if (!Number.isInteger(m.i) || m.i < 0 || m.i >= slides.length || m.id === me) return;
      if (m.i === introTo && intro()) return; // the deck is already there; this preview's intro lands on it by itself
      const sameSlide = m.i === i;
      if (!sameSlide) show(m.i, !!slides[m.i]?.matches('.cover') && !m.op); // the cover's opening only when the deck is playing it
      const targetF = Number.isInteger(m.f) ? m.f : 0;
      const groups = new Map(); frags(i).forEach((x, k) => { const key = idx(x) === Infinity ? `u${k}` : idx(x); (groups.get(key) ?? groups.set(key, []).get(key)).push(x); });
      const vals = [...groups.values()];
      if (slides[i].matches('.madgab')) {
        const back = slides[i].querySelector('.back');
        const wantBack = vals.some((g, k) => g.includes(back) && k < targetF);
        const curBack = back?.dataset.pxTarget !== undefined ? back.dataset.pxTarget === '1' : !!back?.classList.contains('visible');
        if (sameSlide && back && wantBack !== curBack) {
          pixelSwapCard(slides[i], wantBack, true);
        } else if (!pxActive.has(slides[i])) {
          vals.forEach((g, k) => g.forEach(x => x.classList.toggle('visible', k < targetF)));
          slides[i].classList.toggle('revealed', wantBack);
        }
      } else {
        vals.forEach((g, k) => g.forEach(x => x.classList.toggle('visible', k < targetF)));
      }
      document.body.classList.toggle('editing', m.ed === true);
    };
    const playCue = sound => {
      if (sound === 'attention') { [659, 880].forEach((hz, k) => setTimeout(() => tone(hz, 0.32, 0.06, 'sine'), k * 140)); }
      else if (sound === 'reveal') { tone(988, 0.25, 0.06, 'sine'); }
      else if (sound === 'fanfare') { [523, 659, 784, 1047].forEach((hz, k) => setTimeout(() => tone(hz, 0.45, 0.055, 'triangle'), k * 95)); }
      else if (sound === 'countdown') { tone(220, 0.65, 0.09, 'sawtooth'); tone(330, 0.65, 0.07, 'sawtooth'); }
    };
    live = Live.open(prog, m => {
      if (PREVIEW) {
        if (m.t === 'state') apply(Live.clean(m.s, prog));
        else if (m.t === 'pos') mirror(m);
        // the deck started a chapter intro: the big preview plays the same one (the gift box) and lands with it
        else if (m.t === 'chapter' && PROGRAM && !calm.matches && typeof Chapter !== 'undefined' && slides[m.n] && m.n !== i && !intro()) {
          introTo = m.n; Chapter.enter(slides[m.n], () => { introTo = -1; show(m.n, false, true); });
        }
        else if (m.t === 'replay' && PROGRAM && !calm.matches && slides[i].matches('.cover') && typeof Opening !== 'undefined') Opening.play(slides[i]);
        return;
      }
      if (m.t === 'state') apply(Live.clean(m.s, prog));
      else if (m.t === 'go') {
        if (m.to === 'next') next(); else if (m.to === 'prev') prev(); else if (m.to === 'timer') restartTimer(); else if (m.to === 'edit') edit(!editing); else if (m.to === 'spin') { if (!m.id || m.id === me) spin(); }
        else if (m.to === 'unwrap') { if (slides[i].matches('.cover') && !calm.matches && typeof Opening !== 'undefined') { Opening.play(slides[i]); live?.send({ t: 'replay' }); } }
        else if (Number.isInteger(m.to) && m.to >= 0 && m.to < slides.length) show(m.to);
      } else if (m.t === 'fx') {
        if (m.kind === 'burst' && typeof Sky !== 'undefined') {
          if (m.mode === 'cascade') {
            [0.24, 0.5, 0.76].forEach((xr, k) => setTimeout(() => Sky.burst(innerWidth * xr, innerHeight * 0.44, 100, k % 2 ? 'gold' : 'aurora'), k * 160));
          } else Sky.burst(innerWidth * 0.5, innerHeight * 0.46, 140, m.mode || 'default');
        } else if (m.kind === 'chime') {
          playCue(m.sound);
        } else if (m.kind === 'mute') {
          muted = typeof m.on === 'boolean' ? m.on : !muted;
          report();
        }
      } else if (m.t === 'ping') report();
    });
    report = () => {
      const steps = new Map(); // one click = one step, however many fragments it reveals
      frags(i).forEach((x, k) => {
        const key = idx(x) === Infinity ? `u${k}` : idx(x);
        const vis = x.dataset.pxTarget !== undefined ? x.dataset.pxTarget === '1' : x.classList.contains('visible');
        steps.set(key, (steps.get(key) ?? true) && vis);
      });
      live.send({ t: 'pos', id: me, ed: editing, muted, op: typeof Opening !== 'undefined' && Opening.busy, i, f: [...steps.values()].filter(Boolean).length, n: steps.size });
    };
    apply(live.load());
    arrive(slides[i]);
    if (PREVIEW) { report = () => {}; live.send({ t: 'ping' }); } else report();
  }).catch(err => console.error('Show control is off:', err));

  const start = STATIC_SLIDE !== null && Number.isInteger(STATIC_SLIDE) ? STATIC_SLIDE + 1 : parseInt(location.hash.slice(1), 10);
  slides[0].classList.add('on');
  show(start ? start - 1 : 0, STATIC_SLIDE !== null); // a thumbnail shows the slide as it ends, never an opening
  ready = true;
  if (!start && !PREVIEW) { help.hidden = false; setTimeout(() => { help.hidden = true; }, 4000); }
})();
