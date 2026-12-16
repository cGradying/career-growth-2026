// Raffle wheel: draws the entries as slices and turns the canvas so a given slice stops under the pin.
// The winner is chosen before the spin with crypto.getRandomValues (uniform, no modulo bias); the spin only shows it.
const Wheel = (() => {
  const FILL = ['#7B2CBF', '#1352F3', '#3C096C', '#42B1FF', '#A66BFF', '#2a0b5c'];
  const LIGHT = new Set(['#42B1FF', '#A66BFF']);
  const SPIN_MS = 7000;

  function pick(n) {
    const a = new Uint32Array(1), lim = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(a); while (a[0] >= lim);
    return a[0] % n;
  }

  function draw(cv, names) {
    const ctx = cv.getContext("2d"), R = cv.width / 2, n = names.length || 12, s = (Math.PI * 2) / n;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.save(); ctx.translate(R, R);
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + k * s, fill = FILL[k % FILL.length];
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a0 + s); ctx.closePath();
      ctx.fillStyle = names.length ? fill : (k % 2 ? '#3C096C' : '#2a0b5c'); ctx.fill();
      ctx.strokeStyle = 'rgba(244,236,255,0.35)'; ctx.lineWidth = 3; ctx.stroke();
      if (!names.length || names.length > 60) continue;
      const size = Math.max(22, Math.min(64, 900 / names.length + 14));
      ctx.save(); ctx.rotate(a0 + s / 2);
      ctx.fillStyle = LIGHT.has(fill) ? '#240046' : '#F4ECFF';
      ctx.font = `800 ${size}px Montserrat, sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      const t = names[k].length > 18 ? names[k].slice(0, 17) + '…' : names[k];
      ctx.fillText(t, R - 44, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // turn so slice k of n ends under the pin (top), always forward, 6+ full turns, landing inside the slice
  function spinTo(cv, k, n, instant = false) {
    const s = 360 / n, cur = +(cv.dataset.rot || 0);
    const jitter = (Math.random() - 0.5) * s * 0.6;
    const want = (((-(k + 0.5) * s + jitter) % 360) + 360) % 360;
    const target = cur - (cur % 360) + 360 * 6 + want;
    cv.dataset.rot = target;
    cv.style.transition = instant ? 'none' : `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.72, 0.1, 1)`;
    cv.style.transform = `rotate(${target}deg)`;
    return instant ? 0 : SPIN_MS;
  }
  return { pick, draw, spinTo };
})();
