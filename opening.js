// The cover's opening, live (about 7 s, the title settled by 9). One idea: the title comes out of a gift.
// A velvet gift floats down out of the aurora and lands in the snow. It trembles, light leaks under its lid, and its white
// satin bow pulls the ribbon off and flies away. The lid pops, light pours out, and the letters float up out of the box one by
// one, white-hot, each settling into its place and cooling to the title's purple. The empty box melts into sparkles, a light
// sweeps the title, and the bow comes back to crown the H: it becomes the Santa hat.
// Three.js draws the gift and the light on one canvas between the sky and the deck (so the real letters pass in front of it);
// GSAP runs the deck's own pieces and gives the motion its eases. Every frame is a pure function of t (seekable for renders);
// stage px (1920×1080) map through the deck's live fit. Shot list: concepts/intro/shotlist.md (v7).
window.Opening = (() => {
  const DUR = 9.05;
  // the clock (s): it lands, the bow pulls the ribbon off, the lid pops, the letters fly, the box melts, the title locks, the hat
  const T = { land: 1.9, born: 0.42, hop: 2.08, untie: 2.5, pull: 2.85, pop: 3.15, out: 3.27, step: 0.075, fly: 1.5, cool: 0.75, melt: 5.1, lock: 6.15, swoop: 6.2, hat: 6.85, ice: 7.1 };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const smooth = (a, b, x) => { const p = seg(x, a, b); return p * p * (3 - 2 * p); };
  const bump = (t, a, d) => { const p = (t - a) / d; return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p); };
  let E = null; // GSAP eases, once gsap is here
  const ease = () => E || (E = Object.fromEntries(['power1.inOut', 'power2.out', 'power2.in', 'power2.inOut', 'power3.out', 'power3.in', 'power4.out', 'sine.inOut', 'expo.out', 'back.out(1.6)']
    .map(k => [k, gsap.parseEase(k)])));

  let cv, R, scene, cam, ok = null, raf = 0, t0 = 0, sec = null, W = 0, H = 0, st = { s: 1, x: 0, y: 0 }, sky = null;
  let G = {}, Q = null, lets = [], careerSpan = null, careerHTML = '', HAT = [1601, 380], MOUTH = [960, 730];
  const D = 2015; // camera distance: at z = 0 a world unit is a stage px (fov 30°)
  const wx = X => X - 960, wy = Y => 540 - Y; // stage px → world

  // ---------- the gift (world units = stage px at z = 0; the gift's own space has y up from its base) ----------
  const BW = 250, BH = 168, LW = 266, LH = 50, RW = 34; // body, lid, ribbon width
  let BASE = 905; // the snow under the gift (stage y): the sky's snow sits on the window's bottom edge, so size() follows it
  function strip(pts, width, { twist = 0, up = [0, 0, 1], notch = false } = {}) {
    const V = THREE.Vector3, c = new THREE.CatmullRomCurve3(pts.map(p => new V(...p)), false, 'centripetal'), N = 56, U = new V(...up);
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, p = c.getPointAt(u), tg = c.getTangentAt(u);
      const w = U.clone().sub(tg.clone().multiplyScalar(tg.dot(U))).normalize().applyAxisAngle(tg, twist * Math.sin(Math.PI * u));
      const n = new V().crossVectors(tg, w).normalize();
      for (const j of [-1, 0, 1]) {
        const q = p.clone().addScaledVector(w, j * width / 2);
        if (notch && i === N && j === 0) q.addScaledVector(tg, -width * 0.55); // a swallowtail cut at the end
        pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push((j + 1) / 2, u);
      }
      if (i) for (const j of [0, 1]) { const a = (i - 1) * 3 + j, b = i * 3 + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  }
  // box uvs from the position, so the print keeps one size on every face (a tile of S world units)
  function boxUV(g, S) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv.setXY(i, u / S + 0.5, v / S + 0.5); }
    return g; }
  function tex(draw, size = 256) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  function buildGift() {
    const M = THREE;
    // the paper: deep violet with a quiet print of little four-point stars; the satin: a bright line down the middle, softer edges
    const paper = tex((g, S) => { g.fillStyle = '#4c18aa'; g.fillRect(0, 0, S, S);
      const star = (x, y, k, a) => { g.globalAlpha = a; g.beginPath(); g.moveTo(x, y - k); g.quadraticCurveTo(x, y, x + k, y); g.quadraticCurveTo(x, y, x, y + k); g.quadraticCurveTo(x, y, x - k, y); g.quadraticCurveTo(x, y, x, y - k); g.fill(); };
      g.fillStyle = '#c9a6ff'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cx = (x + (y % 2) * 0.5 + 0.25) * S / 8, cy = (y + 0.5) * S / 8; star(cx, cy, S / 34, 0.5); star(cx + S / 16, cy + S / 22, S / 90, 0.35); } g.globalAlpha = 1; }, 512);
    const sat = tex((g, S) => { const r = g.createLinearGradient(0, 0, S, 0); [[0, '#c9bde4'], [0.08, '#f3eeff'], [0.3, '#ffffff'], [0.47, '#e9e2fb'], [0.5, '#ffffff'], [0.53, '#e9e2fb'], [0.7, '#ffffff'], [0.92, '#f3eeff'], [1, '#c9bde4']].forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, S, S); }, 128);
    paper.wrapS = paper.wrapT = 1000; // repeat
    const velvet = new M.MeshPhysicalMaterial({ map: paper, roughness: 0.62, sheen: 0.9, sheenColor: 0xe6c8ff, sheenRoughness: 0.36, clearcoat: 0.15, clearcoatRoughness: 0.5, envMapIntensity: 0.35 });
    const satin = new M.MeshPhysicalMaterial({ map: sat, color: 0xffffff, roughness: 0.2, metalness: 0.08, sheen: 0.5, sheenColor: 0xbcd6ff, sheenRoughness: 0.25, clearcoat: 0.85, clearcoatRoughness: 0.14,
      iridescence: 0.75, iridescenceIOR: 1.3, iridescenceThicknessMinimum: 240, iridescenceThicknessMaximum: 520, side: M.DoubleSide, envMapIntensity: 1.1,
      emissive: 0xe8e0ff, emissiveIntensity: 0.22 }); // white satin keeps a little of its own light in the night
    const gift = new M.Group(), body = new M.Mesh(boxUV(new M.RoundedBoxGeometry(BW, BH, BW, 4, 9), 250), velvet); body.position.y = BH / 2; gift.add(body);
    const lidG = new M.Group(); lidG.position.y = BH - 8; gift.add(lidG);
    const lid = new M.Mesh(boxUV(new M.RoundedBoxGeometry(LW, LH, LW, 4, 9), 250), velvet); lid.position.y = LH / 2; lidG.add(lid);
    // the ribbon: a band down each side of the body and the lid, two across the lid's top; pulled, they slide up into the bow
    const sides = [], tops = [];
    const band = (w, h, parent, y0) => { for (let k = 0; k < 4; k++) { const g = new M.PlaneGeometry(w, h); g.translate(0, -h / 2, 0); const m = new M.Mesh(g, satin), a = k * Math.PI / 2, r = (parent === lidG ? LW : BW) / 2 + 0.9;
      m.rotation.y = a; m.position.set(Math.sin(a) * r, y0, Math.cos(a) * r); parent.add(m); sides.push(m); } };
    band(RW, BH - 6, gift, BH - 4); band(RW, LH, lidG, LH);
    for (const a of [0, Math.PI / 2]) { const g = new M.PlaneGeometry(RW, LW + 2); const m = new M.Mesh(g, satin); m.rotation.set(-Math.PI / 2, 0, a); m.position.y = LH + 0.9; lidG.add(m); tops.push(m); }
    // the bow: two loops, two tails with swallowtail ends, a knot; it stands on the lid, facing front
    const bow = new M.Group(), loops = [], tails = [];
    for (const s of [1, -1]) {
      const L = new M.Mesh(strip([[0, 6, 0], [s * 30, 44, 16], [s * 86, 86, 26], [s * 140, 74, 12], [s * 150, 30, -10], [s * 102, 10, -20], [s * 38, 8, -8], [0, 6, 0]], 44, { twist: s * 0.5 }), satin);
      const Tl = new M.Mesh(strip([[s * 6, 2, 8], [s * 30, 0, 50], [s * 54, -1, 100], [s * 66, -8, 134], [s * 74, -40, 142], [s * 82, -92, 144], [s * 94, -132, 142]], 38, { up: [1, 0, 0], twist: s * 0.3, notch: true }), satin);
      bow.add(L, Tl); loops.push(L); tails.push(Tl);
    }
    const knot = new M.Mesh(new M.RoundedBoxGeometry(40, 34, 28, 3, 11), satin); knot.position.y = 10; bow.add(knot);
    // light: a glow skirt under the lid (the seam), the box full of light when it opens, a soft shadow in the snow
    const add = (map, opts = {}) => new M.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: M.AdditiveBlending, toneMapped: false, ...opts });
    const ring = tex((g, s) => { const r = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, 'rgba(240,232,255,1)'); r.addColorStop(1, 'rgba(200,170,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
    const disc = tex((g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(236,224,255,0.85)'); r.addColorStop(1, 'rgba(190,150,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
    const dark = tex((g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(24,4,60,0.85)'); r.addColorStop(0.5, 'rgba(24,4,60,0.35)'); r.addColorStop(1, 'rgba(24,4,60,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
    const seam = new M.Mesh(new M.PlaneGeometry(LW * 1.5, LW * 1.5), add(ring, { opacity: 0 })); seam.rotation.x = -Math.PI / 2; seam.position.y = BH - 6; gift.add(seam);
    const fill = new M.Mesh(new M.PlaneGeometry(BW * 1.15, BW * 1.15), add(disc, { opacity: 0 })); fill.rotation.x = -Math.PI / 2; fill.position.y = BH + 1; gift.add(fill);
    const ground = new M.Group(), shadow = new M.Mesh(new M.PlaneGeometry(BW * 2.2, BW * 2.2), new M.MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = -1; ground.add(shadow); ground.rotation.x = 0.2;
    scene.add(ground, gift, bow);
    G = { gift, body, lidG, lid, sides, tops, bow, loops, tails, knot, seam, fill, shadow, ground, velvet };
  }

  // ---------- light: one instanced quad per glow, glint, beam or streak, additive, in stage px ----------
  const QN = 900, SH = { glow: 0, star: 1, beam: 2, streak: 3, ring: 4 };
  function buildQuads() {
    const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index; g.setAttribute('position', base.getAttribute('position'));
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(QN * k), k); a.setUsage(35048); g.setAttribute(n, a); return a; };
    Q = { g, pos: A('iPos', 3), sz: A('iSz', 3), col: A('iCol', 4), shp: A('iShape', 1), n: 0 }; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 iPos; attribute vec3 iSz; attribute vec4 iCol; attribute float iShape; varying vec2 vUv; varying vec4 vCol; varying float vShape;
        void main() { vec2 c = position.xy * iSz.xy; float r = iSz.z; c = vec2(c.x * cos(r) - c.y * sin(r), c.x * sin(r) + c.y * cos(r));
          vUv = position.xy * 2.0; vCol = iCol; vShape = iShape; gl_Position = projectionMatrix * viewMatrix * vec4(iPos + vec3(c, 0.0), 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vCol; varying float vShape;
        void main() { vec2 u = vUv; float d2 = dot(u, u), a;
          if (vShape < 0.5) a = exp(-d2 * 4.5);
          else if (vShape < 1.5) a = exp(-d2 * 40.0) + 0.55 * (exp(-abs(u.y) * 46.0) * exp(-abs(u.x) * 3.2) + exp(-abs(u.x) * 46.0) * exp(-abs(u.y) * 3.2)) + 0.18 * exp(-d2 * 6.0);
          else if (vShape < 2.5) { float y = u.y * 0.5 + 0.5; a = (exp(-u.x * u.x * 5.0) * 0.55 + exp(-u.x * u.x * 70.0)) * pow(1.0 - y, 1.6) * smoothstep(0.0, 0.06, y); }
          else if (vShape < 3.5) { float x = 1.0 - abs(u.x); a = (exp(-u.y * u.y * 260.0) + 0.35 * exp(-u.y * u.y * 9.0)) * x * x; }
          else { float d = sqrt(d2); a = exp(-(d - 0.82) * (d - 0.82) * 160.0) + 0.25 * exp(-(d - 0.7) * (d - 0.7) * 20.0); }
          gl_FragColor = vec4(vCol.rgb, vCol.a * a); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; scene.add(mesh);
  }
  // one light: stage px x, y; w, h; color [r, g, b] 0..1; alpha; shape; rotation (rad)
  function q(x, y, w, h, c, a, shape = 0, rot = 0) {
    if (a <= 0.002 || Q.n >= QN) return; const i = Q.n++;
    Q.pos.array.set([wx(x), wy(y), 0], i * 3); Q.sz.array.set([w, h, rot], i * 3); Q.col.array.set([c[0], c[1], c[2], Math.min(a, 4)], i * 4); Q.shp.array[i] = shape;
  }
  const WHITE = [1, 1, 1], ICE = [0.94, 0.9, 1], LILAC = [0.8, 0.6, 1], BLUE = [0.55, 0.78, 1];

  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // sparkle sets, fixed at load so every render of a frame is the same frame
  const R0 = rng(1219), pick = a => a[(R0() * a.length) | 0];
  const TRAIL = Array.from({ length: 110 }, (_, i) => ({ b: lerp(T.born + 0.15, T.land, (i + R0()) / 110), ox: (R0() - 0.5) * 220, oy: (R0() - 0.5) * 160, vy: -20 - R0() * 40, s: 3 + R0() * 6, c: pick([WHITE, ICE, LILAC]) }));
  const PUFF = Array.from({ length: 40 }, () => ({ a: (R0() - 0.5) * Math.PI, v: 90 + R0() * 260, s: 10 + R0() * 22, up: 10 + R0() * 40 }));
  const BURST = Array.from({ length: 110 }, () => ({ a: -Math.PI / 2 + (R0() - 0.5) * 1.9, v: 160 + R0() * 560, s: 3 + R0() * 7, l: 0.8 + R0() * 0.9, star: R0() < 0.18, c: pick([WHITE, WHITE, ICE, LILAC, BLUE]) }));
  const MELT = Array.from({ length: 90 }, () => ({ ox: (R0() - 0.5) * BW, oy: R0() * (BH + LH), v: 50 + R0() * 190, sw: (R0() - 0.5) * 60, s: 3 + R0() * 6, d: R0() * 0.45, l: 0.9 + R0() * 0.8, c: pick([WHITE, ICE, LILAC, LILAC, BLUE]) }));
  const BOWDUST = Array.from({ length: 90 }, (_, i) => ({ b: i < 55 ? lerp(T.pull + 0.05, T.pull + 1.0, (i + R0()) / 55) : lerp(T.swoop, T.hat, (i - 55 + R0()) / 35), ox: (R0() - 0.5) * 50, oy: (R0() - 0.5) * 40, s: 2.5 + R0() * 5, c: pick([WHITE, ICE, BLUE]) }));

  // ---------- motion: pure functions of t ----------
  let craneK = t => 1 - (t < 2.5 ? ((p => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)(t / 2.5)) : 1);
  // the gift: it floats down out of the sky, turning, and settles into the snow (riding the snow layer while the camera cranes)
  function giftAt(t) {
    // it is born in a flash high in the sky (T.born), then floats down, turning, into the snow
    const e = ease(), f = e['power2.out'](seg(t, T.born, T.land)), y = lerp(250, BASE, f) + 160 * craneK(t);
    const hop = 26 * bump(t, T.hop, 0.22) + 15 * bump(t, T.hop + 0.24, 0.18); // it can't wait: two little hops
    const sq = (t < T.land ? 0 : Math.exp(-(t - T.land) * 7) * Math.cos((t - T.land) * 22) * (1 - seg(t, T.land + 0.6, T.land + 0.9)))
      - 0.5 * bump(t, T.hop - 0.06, 0.1) + 0.7 * bump(t, T.hop + 0.2, 0.12) + 0.45 * bump(t, T.hop + 0.41, 0.1);
    return { x: 960, y: y - hop, ry: lerp(-2.9, -0.52, e['power3.out'](seg(t, 0, T.land + 0.25))), rz: 0.12 * Math.sin(t * 2.3) * (1 - f), sq, born: e['back.out(1.6)'](seg(t, T.born - 0.04, T.born + 0.4)) };
  }
  // the bow: it lifts off pulling the ribbon, rises turning, waits up by the hat, then swoops down onto the H
  const bez = (a, b, c, d, p) => { const m = 1 - p; return [0, 1].map(k => m ** 3 * a[k] + 3 * m * m * p * b[k] + 3 * m * p * p * c[k] + p ** 3 * d[k]); };
  function bowAt(t) {
    const e = ease(), g = giftAt(t), top = [g.x, g.y - (BH - 8 + LH) * (1 - 0.07 * g.sq)];
    if (t < T.pull) return { x: top[0], y: top[1], s: 1, free: 0, on: 1 };
    if (t < T.swoop) { const p = e['power2.inOut'](seg(t, T.pull, T.pull + 1.1)), [x, y] = bez(top, [top[0] + 60, top[1] - 420], [HAT[0] + 120, 160], [HAT[0] + 420, -260], p);
      return { x, y, s: lerp(1, 0.75, p), free: 1, on: p < 1 }; }
    const p = e['power2.out'](seg(t, T.swoop, T.hat)), [x, y] = bez([HAT[0] + 340, -200], [HAT[0] + 260, HAT[1] - 260], [HAT[0] + 120, HAT[1] - 40], HAT, p);
    return { x, y, s: lerp(0.75, 0.5, p), free: 1, on: 1 };
  }
  // a letter: out of the box mouth, white-hot and small, rising and turning; it floats just past its place and settles into it
  function letterAt(i, t) {
    const L = lets[i], e = ease(), ts = T.out + i * T.step, p = (t - ts) / T.fly;
    if (p <= 0) return null;
    const a = clamp(p / 0.72), b = clamp((p - 0.72) / 0.28), lift = L.lift;
    const x = lerp(L.dx, 0, e['power2.out'](a)) + L.sway * Math.sin(Math.PI * a);
    const y = a < 1 ? lerp(L.dy, -lift, e['power3.out'](a)) : lerp(-lift, 0, e['sine.inOut'](b));
    const r = 1 - e['power3.out'](clamp(p / 0.95)), s = lerp(0.2, 1, e['power2.out'](a)) * (1 + 0.04 * bump(t, ts + T.fly - 0.02, 0.3));
    return { x, y, z: -260 * (1 - e['power3.out'](a)), rx: 68 * r, ry: L.ry * r, rz: L.rz * r, s, o: clamp(p / 0.12), fixed: p >= 1, land: ts + T.fly };
  }

  // ---------- one frame ----------
  function frame(t) {
    moveSky(t);
    letters(t);
    gift3d(t);
    Q.n = 0; light(t);
    for (const k of ['pos', 'sz', 'col', 'shp']) { Q[k].needsUpdate = true; Q[k].clearUpdateRanges?.(); }
    Q.g.instanceCount = Q.n;
    R.render(scene, cam);
  }
  function gift3d(t) {
    const e = ease(), g = giftAt(t), { gift, lidG, sides, tops, bow, loops, tails, seam, fill, shadow, ground } = G;
    const melt = e['power3.in'](seg(t, T.melt, T.melt + 0.55));
    gift.position.set(wx(g.x), wy(g.y), 0);
    gift.rotation.set(0.2, g.ry, g.rz);
    const k = (1 - melt) * Math.max(g.born, 0.0001); gift.scale.set((1 + 0.05 * g.sq) * k, (1 - 0.08 * g.sq) * k, (1 + 0.05 * g.sq) * k); gift.visible = k > 0.001;
    // it trembles, the lid lifting a hair, light leaking under it
    const tr = smooth(T.land + 0.35, T.untie, t) * (1 - seg(t, T.pop - 0.05, T.pop));
    const pop = e['power3.out'](seg(t, T.pop, T.pop + 0.4)), toss = e['power2.inOut'](seg(t, T.pop + 0.12, T.pop + 0.95)), away = e['power2.in'](seg(t, T.pop + 0.7, T.pop + 1.05));
    lidG.position.set(170 * toss, BH - 8 + 3 * tr * Math.abs(Math.sin(t * 31)) + 120 * pop - 90 * toss, -330 * toss);
    lidG.rotation.set(-0.7 * pop - 0.9 * toss + 0.025 * tr * Math.sin(t * 47), 0.6 * toss, -0.25 * pop - 0.6 * toss + 0.03 * tr * Math.sin(t * 39));
    const ls = 1 - away; lidG.scale.setScalar(Math.max(ls, 0.0001)); lidG.visible = ls > 0.001;
    // the ribbon slides up into the bow: the side bands from the bottom, then the top bands into the knot
    const up = e['power2.in'](seg(t, T.untie + 0.1, T.pull + 0.05)), top = e['power2.in'](seg(t, T.pull - 0.12, T.pull + 0.12));
    sides.forEach(m => { m.scale.y = Math.max(1 - up, 0.0001); m.visible = up < 0.999; });
    tops.forEach(m => { m.scale.y = Math.max(1 - top, 0.0001); m.visible = top < 0.999; });
    // the bow: it gathers as it pulls (the loops draw in), flies, and opens again, small, to wait by the hat
    const b = bowAt(t), gather = e['power2.inOut'](seg(t, T.untie, T.pull + 0.1)), reopen = e['back.out(1.6)'](seg(t, T.pull + 0.5, T.pull + 1.3));
    const bl = 1 - 0.55 * gather + 0.55 * reopen;
    loops.forEach((m, j) => { m.scale.setScalar(bl); m.rotation.z = (j ? -1 : 1) * 0.35 * gather * (1 - reopen); });
    tails.forEach(m => { m.scale.setScalar(Math.max(1 - 0.85 * gather + 0.5 * reopen, 0.0001)); });
    if (!b.free) { bow.position.set(wx(b.x), wy(b.y), 0); bow.rotation.copy(lidG.rotation); bow.rotation.x += 0.2; bow.rotation.y += g.ry; }
    else { const spin = e['power3.out'](seg(t, T.pull, T.pull + 1.3)), w = seg(t, T.swoop, T.hat);
      bow.position.set(wx(b.x), wy(b.y), 0); bow.rotation.set(0.2 * (1 - spin), lerp(g.ry, Math.PI * 2, spin) + 0.9 * (1 - ease()['power2.out'](w)) * (w > 0), 0.08 * Math.sin(t * 2.2) + 0.28 * w); }
    const into = e['power2.in'](seg(t, T.hat - 0.12, T.hat + 0.1));
    bow.scale.setScalar(Math.max(b.s * (1 - into), 0.0001) * (b.free ? 1 : k)); bow.visible = into < 0.999 && (b.free || k > 0.001) && b.on;
    // light from inside
    seam.material.opacity = smooth(T.land + 0.3, T.untie + 0.3, t) * (0.65 + 0.35 * Math.sin(t * 23) ** 2) * (1 - pop);
    fill.material.opacity = 1.6 * pop * (1 - melt);
    // a soft shadow in the snow: bigger and darker as the gift comes down
    const near = smooth(T.land - 0.9, T.land, t);
    ground.position.set(wx(g.x) + 10, wy(BASE + 160 * craneK(t)) + 1, 0); shadow.scale.setScalar(lerp(1.6, 1, near) * k);
    shadow.material.opacity = 0.9 * near * k;
  }
  function letters(t) {
    for (let i = 0; i < lets.length; i++) {
      const L = lets[i], s = letterAt(i, t), el = L.el;
      // until the sweep reaches it a letter has no shadows of its own (the canvas behind it is its glow) and stays on the GPU;
      // then it takes its real drop-shadows and drops back into the page (one repaint each, under the sweep's light)
      const home = sweepX(t) >= L.cx;
      if (home !== L.home) { L.home = home; if (home) { if (L.kind === 'l') el.style.removeProperty('filter'); else el.style.filter = L.rest; } else el.style.filter = 'none'; }
      if (!s) { el.style.opacity = '0'; el.style.transform = 'scale(0.2)'; continue; }
      el.style.opacity = s.o >= 1 ? '' : s.o.toFixed(3);
      el.style.transform = home ? '' : t > s.land + 0.32 ? 'translateZ(0)' : `perspective(900px) translate3d(${s.x.toFixed(2)}px,${s.y.toFixed(2)}px,${s.z.toFixed(1)}px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg) rotate(${s.rz.toFixed(2)}deg) scale(${s.s.toFixed(4)})`;
      // white-hot while it flies; on landing it cools through blue to the title's purple (the deck's own ignite colours)
      const c = clamp((t - s.land + 0.05) / T.cool);
      if (L.kind === 'l') {
        if (c >= 1) { el.style.removeProperty('--ia'); el.style.removeProperty('--ib'); }
        else { const [ia, ib] = cool(c); el.style.setProperty('--ia', ia); el.style.setProperty('--ib', ib); }
      } else { const [ia, ib] = cool(c), a = 1 - smooth(0.62, 1, c), rgba = h => { const [r, g, b] = gsap.utils.splitColor(h); return `rgba(${r},${g},${b},${a.toFixed(3)})`; };
        el.style.backgroundImage = `linear-gradient(180deg, ${rgba(ia)} 10%, ${rgba(ib)} 100%), ${L.ignite}`; }
    }
  }
  // the title's sweep: a white streak crossing the title left to right
  const sweepX = t => t < T.lock ? -1e4 : lerp(200, 1720, ease()['power2.inOut'](seg(t, T.lock, T.lock + 0.55)));
  const COOL = [[0, '#FFFFFF', '#FFFFFF'], [0.22, '#FFFFFF', '#E6FAFF'], [0.55, '#C6F6FF', '#3F8CFF'], [1, '#F3DDFF', '#B57BFF']];
  function cool(c) { let k = 1; while (k < COOL.length - 1 && COOL[k][0] < c) k++; const [a, b] = [COOL[k - 1], COOL[k]], p = (c - a[0]) / (b[0] - a[0]);
    return [gsap.utils.interpolate(a[1], b[1], p), gsap.utils.interpolate(a[2], b[2], p)]; }

  function light(t) {
    const e = ease(), g = giftAt(t);
    // its birth: a point of light gathers in the sky, flashes, and the gift is there
    const b0 = giftAt(T.born), bx = b0.x, by = b0.y - 100, gather = Math.pow(seg(t, 0.02, T.born), 2) * (t < T.born + 0.02);
    const burst = Math.exp(-Math.max(0, t - T.born) * 6) * seg(t, T.born - 0.05, T.born);
    q(bx, by, 60 + 160 * gather, 60 + 160 * gather, WHITE, 1.2 * gather, SH.star, 0.3 * t); q(bx, by, 220, 220, ICE, 0.6 * gather);
    q(bx, by, 900, 900, WHITE, 0.85 * burst); q(bx, by, 420, 420, WHITE, 1.4 * burst, SH.star); q(bx, by, 1300, 50, WHITE, 0.9 * burst, SH.streak);
    for (const p of BURST) { const age = t - T.born; if (age < 0 || age > p.l * 0.7) continue; const f = 1 - age / (p.l * 0.7), d = p.v * 0.6 * (1 - Math.exp(-age * 3)) / 3, a = p.a * 3.3;
      q(bx + Math.cos(a) * d, by + Math.sin(a) * d, p.s * 3, p.s * 3, p.c, 0.8 * f, SH.glow); }
    // the gift's halo and the sparkles it sheds on the way down
    const fall = 1 - seg(t, T.land, T.land + 0.6);
    q(g.x, g.y - 110, 520, 520, LILAC, 0.22 * fall * g.born);
    for (const p of TRAIL) { const age = t - p.b; if (age < 0 || age > 0.9) continue; const at = giftAt(p.b), f = 1 - age / 0.9;
      q(at.x + p.ox, at.y - 100 + p.oy + p.vy * age, p.s * 3, p.s * 3, p.c, 0.9 * f * f, SH.glow); }
    // landing: a puff of snow dust
    for (const p of PUFF) { const age = t - T.land; if (age < 0 || age > 1.1) continue; const f = 1 - age / 1.1, d = p.v * (1 - Math.exp(-age * 3.2)) / 3.2;
      q(g.x + Math.sin(p.a) * d * 1.6, g.y - 6 - p.up * (1 - Math.exp(-age * 4)) + Math.cos(p.a) * d * 0.18, p.s * 2.4, p.s * 1.6, ICE, 0.32 * f, SH.glow); }
    // the seam: light leaking under the lid
    const seamA = smooth(T.land + 0.3, T.untie + 0.3, t) * (1 - seg(t, T.pop, T.pop + 0.2));
    q(g.x, g.y - BH + 4, 420, 120, ICE, 0.35 * seamA * (0.7 + 0.3 * Math.sin(t * 19) ** 2));
    // the pop: a flash, a streak, a burst, and a beam that stays while the letters fly out
    const mx = MOUTH[0], my = g.y - BH;
    const flash = Math.exp(-Math.max(0, t - T.pop) * 5) * seg(t, T.pop - 0.04, T.pop);
    q(mx, my, 900, 900, WHITE, 0.9 * flash); q(mx, my, 1500, 70, WHITE, 1.1 * flash, SH.streak);
    const beam = seg(t, T.pop - 0.02, T.pop + 0.12) * (1 - smooth(T.melt - 0.2, T.melt + 0.5, t));
    q(mx, my - 470, 620, 940, ICE, 0.7 * beam, SH.beam); q(mx, my - 420, 190, 840, WHITE, 0.9 * beam, SH.beam);
    q(mx, my, 460, 220, LILAC, 0.5 * beam); q(mx, g.y - 8, 1100, 200, ICE, 0.32 * beam);
    for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.2 + 0.05 * Math.sin(t * 0.9 + k * 1.7), h = 700 + 160 * Math.sin(k * 2.3), w = 70 + 40 * ((k * 37) % 5) / 5;
      const fl = 0.55 + 0.45 * Math.sin(t * (1.3 + k * 0.17) + k) ** 2;
      q(mx + Math.sin(a) * h / 2, my - Math.cos(a) * h / 2, w, h, k % 3 ? ICE : BLUE, 0.4 * beam * fl * (1 - 0.6 * Math.abs(k - 4) / 4), SH.beam, -a); }

    for (const p of BURST) { const age = t - T.pop; if (age < 0 || age > p.l) continue; const f = 1 - age / p.l, d = p.v * (1 - Math.exp(-age * 2.6)) / 2.6;
      const x = mx + Math.cos(p.a) * d, y = my + Math.sin(p.a) * d + 140 * age * age;
      q(x, y, p.s * (p.star ? 9 : 3), p.s * (p.star ? 9 : 3), p.c, (p.star ? 0.9 : 1) * f, p.star ? SH.star : SH.glow, 0.4); }
    // the letters: a backlight while they fly, a comet tail, a glint as each one settles
    for (let i = 0; i < lets.length; i++) {
      const L = lets[i], s = letterAt(i, t); if (!s) continue;
      const fade = 1 - seg(t, s.land - 0.1, s.land + 0.6), cx = L.cx + s.x, cy = L.cy + s.y, rest = (1 - fade) * (L.home ? 0 : 1);
      q(cx, cy, L.h * 1.9 * s.s, L.h * 1.9 * s.s, ICE, 0.42 * s.o * fade); q(cx, cy, L.h * 0.9 * s.s, L.h * 0.9 * s.s, WHITE, 0.3 * s.o * fade);
      q(L.cx, L.cy, L.h * 1.5, L.h * 1.25, LILAC, 0.2 * rest);
      for (let k = 1; k <= 7; k++) { const p = letterAt(i, t - k * 0.03); if (!p) break; q(L.cx + p.x, L.cy + p.y, 46 * p.s, 46 * p.s, k < 3 ? WHITE : LILAC, 0.5 * (1 - k / 8) * fade * p.o, SH.glow); }
      const gl = bump(t, s.land - 0.06, 0.42);
      q(L.cx + L.gx, L.cy + L.gy, 190, 190, WHITE, 1.1 * gl, SH.star, 0.2); q(L.cx, L.cy, L.h * 1.6, L.h * 1.6, ICE, 0.3 * gl);
    }
    // the lid melts into sparkles; then the empty box does
    meltSparks(t, T.pop + 0.72, { x: 960 + 150, y: BASE - BH - 40 }, -1, 0.5);
    meltSparks(t, T.melt, g, 0, 1);
    q(g.x, g.y - BH / 2, 600, 600, ICE, 0.4 * bump(t, T.melt + 0.1, 0.7));
    // the bow's own glow and the dust it sheds
    const b = bowAt(t), into = seg(t, T.hat - 0.12, T.hat + 0.1);
    if (b.free && b.on) q(b.x, b.y, 300 * b.s, 300 * b.s, BLUE, 0.3 * (1 - into)), q(b.x, b.y, 160 * b.s, 160 * b.s, WHITE, 0.35 * (1 - into));
    for (const p of BOWDUST) { const age = t - p.b; if (age < 0 || age > 0.8) continue; const at = bowAt(p.b), f = 1 - age / 0.8;
      q(at.x + p.ox, at.y + p.oy + 30 * age, p.s * 3, p.s * 3, p.c, 0.9 * f * f); }
    // the title locks: a white sweep across it
    const lp = seg(t, T.lock, T.lock + 0.55), la = bump(t, T.lock, 0.55);
    // (the canvas is behind the deck, so this is a backlight: it haloes the letters as it passes behind them)
    q(sweepX(t), 405, 380, 820, ICE, 0.75 * la); q(sweepX(t), 405, 150, 700, WHITE, 0.6 * la, SH.glow); q(sweepX(t), 405, 1300, 60, WHITE, 0.8 * la, SH.streak);
    // the hat lights up as the bow becomes it
    const hf = Math.exp(-Math.max(0, t - T.hat) * 4.5) * seg(t, T.hat - 0.1, T.hat);
    q(HAT[0], HAT[1], 520, 520, WHITE, 0.75 * hf); q(HAT[0], HAT[1], 300, 300, WHITE, 1.2 * hf, SH.star, 0.3);
  }
  function meltSparks(t, t0, at, yo, k) {
    for (const p of MELT) { const age = t - t0 - p.d * k; if (age < 0 || age > p.l) continue; const f = 1 - age / p.l;
      const lid = yo < 0; q(at.x + p.ox * (lid ? 0.6 : 1) + p.sw * age, at.y - p.oy * (lid ? 0.25 : 1) - p.v * age * (lid ? 0.6 : 1), p.s * 3, p.s * 3, p.c, f * (lid ? 0.7 : 1), SH.glow); }
  }

  // ---------- setup ----------
  function init() {
    if (ok !== null) return ok;
    try {
      if (typeof THREE === 'undefined' || typeof gsap === 'undefined') return (ok = false);
      cv = document.createElement('canvas'); cv.id = 'opening'; cv.setAttribute('aria-hidden', 'true');
      (document.getElementById('sky') || document.body.firstChild).after(cv); // between the sky and the deck
      R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      R.setClearColor(0x000000, 0); R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
      scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(); cam.position.set(0, 0, D);
      const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose();
      const key = new THREE.DirectionalLight(0xfff2ea, 3.4); key.position.set(-650, 900, 700);
      const rim = new THREE.DirectionalLight(0x5f9dff, 5.0); rim.position.set(800, 420, -700); // a hint of blue on the edges
      const fillL = new THREE.DirectionalLight(0xc9a6ff, 0.9); fillL.position.set(300, -200, 900);
      scene.add(key, rim, fillL, new THREE.HemisphereLight(0xb58cff, 0x1c0840, 0.55));
      buildGift(); buildQuads();
      addEventListener('resize', () => { if (raf) { size(); measure(); } });
      return (ok = true);
    } catch (e) { console.warn('opening: no WebGL, the cover shows its title', e); return (ok = false); }
  }
  function size() {
    W = innerWidth; H = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); R.setSize(W, H, false);
    const r = document.getElementById('deck').getBoundingClientRect(); st = { s: r.width / 1920, x: r.left, y: r.top };
    // the window, in stage px, as an off-axis frustum: z = 0 is the stage plane, whatever the window's shape
    const n = 40, k = n / D, Xl = -st.x / st.s, Xr = (W - st.x) / st.s, Yt = -st.y / st.s, Yb = (H - st.y) / st.s;
    BASE = Math.max(905, Yb - 175);
    cam.projectionMatrix.makePerspective((Xl - 960) * k, (Xr - 960) * k, (540 - Yt) * k, (540 - Yb) * k, n, 6000);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  // where each letter and the hat rest (stage px, measured untransformed)
  function measure() {
    const R2 = el => { const b = el.getBoundingClientRect(); return [(b.left - st.x) / st.s, (b.top - st.y) / st.s, b.width / st.s, b.height / st.s]; };
    const keep = lets.map(L => [L.el.style.transform, L.el.style.opacity]); lets.forEach(L => { L.el.style.transform = ''; });
    const R1 = rng(7), mx = MOUTH[0];
    lets.forEach((L, i) => { const [x, y, w, h] = R2(L.el); L.cx = x + w / 2; L.cy = y + h / 2; L.h = h;
      L.dx = mx + (R1() - 0.5) * 40 - L.cx; L.dy = BASE - BH - 20 - L.cy; L.lift = L.kind === 'l' ? 30 : 38; L.sway = (L.cx < 960 ? -1 : 1) * (40 + R1() * 60);
      L.ry = (R1() - 0.5) * 110; L.rz = (R1() - 0.5) * 46; L.gx = (R1() - 0.2) * w * 0.4; L.gy = -h * (0.18 + R1() * 0.2); });
    lets.forEach((L, i) => { L.el.style.transform = keep[i][0]; L.el.style.opacity = keep[i][1]; });
    const h = sec.querySelector('.hat'); if (h) { const m = sec.querySelector('.mark'), b = R2(m); HAT = [b[0] + h.offsetLeft + h.offsetWidth / 2, b[1] + h.offsetTop + h.offsetHeight * 0.5]; }
  }
  // CAREER is one gradient-clipped word: split it into letters that each carry their slice of the same gradient
  function split() {
    careerSpan = sec.querySelector('.career > span'); careerHTML = careerSpan.innerHTML;
    const txt = careerSpan.firstChild, cs = getComputedStyle(careerSpan), word = careerSpan.getBoundingClientRect().width / st.s, x0 = careerSpan.getBoundingClientRect().left;
    const at = [...txt.data].map((_, i) => { const r = document.createRange(); r.setStart(txt, i); r.setEnd(txt, i + 1); const b = r.getBoundingClientRect(); return [(b.left - x0) / st.s, b.width / st.s]; });
    const filter = cs.filter; careerSpan.textContent = '';
    const out = [...txt.data].map((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.className = 'op-ch';
      // white-hot (a flat layer over the word's own gradient) while it flies; the layer cools and fades to the gradient beneath
      s.style.cssText = `display:inline-block;background-image:linear-gradient(transparent, transparent), ${cs.backgroundImage};background-size:100% 100%,${(4 * word).toFixed(1)}px 100%;background-position:0 0,${(-at[i][0]).toFixed(1)}px 0;background-repeat:no-repeat;-webkit-background-clip:text;background-clip:text;color:transparent;filter:${filter}`;
      careerSpan.append(s); return { el: s, kind: 'c', ignite: cs.backgroundImage, rest: filter }; });
    careerSpan.style.background = 'none'; careerSpan.style.filter = 'none';
    // the split boxes lose the word's kerning: nudge each letter back to where it was
    out.forEach((L, i) => { const now = (L.el.getBoundingClientRect().left - x0) / st.s; if (Math.abs(now - at[i][0]) > 0.05) L.el.style.marginLeft = `${(at[i][0] - now).toFixed(2)}px`; });
    return out;
  }
  function unsplit() { if (careerSpan) { careerSpan.innerHTML = careerHTML; careerSpan.style.background = ''; careerSpan.style.filter = ''; careerSpan = null; } }

  // the deck's own pieces: CSS animations (the compositor runs them off the main thread), started with the clock
  const CSS = `@media (prefers-reduced-motion: no-preference) {
  .cover.op7 .brand img:first-child { animation: op7-in 0.6s 0.25s ease both; }
  .cover.op7 .brand .chip { animation: op7-chip 0.8s 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
  .cover.op7 .brand p { animation: op7-word 0.9s 0.65s var(--out) both; }
  .cover.op7 .hat { animation: op7-hat 0.9s ${T.hat - 0.06}s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
  .cover.op7 .ice { animation: drip 0.8s ${T.ice}s var(--out) both; } .cover.op7 .ice.i2 { animation-delay: ${T.ice + 0.1}s; }
  .cover.op7 .tag { animation: op7-in 0.5s ${T.ice + 0.2}s ease both, ignite 1.8s ${T.ice + 0.2}s var(--sweep) both; }
  .cover.op7 .meta { animation: rise 0.9s ${T.ice + 0.55}s var(--out) both; }
  .cover.op7 .alf { animation: peek 1s ${T.ice + 0.9}s var(--out) both; } }
@keyframes op7-in { from { opacity: 0; } }
@keyframes op7-chip { from { opacity: 0; transform: translateX(-40px) scale(0.4) rotate(90deg); } }
@keyframes op7-word { from { opacity: 0; clip-path: inset(0 100% 0 0); transform: translateX(-14px); } to { clip-path: inset(0 0 0 0); } }
@keyframes op7-hat { from { opacity: 0; transform: scale(0.15) rotate(-35deg); filter: brightness(3.2) drop-shadow(0 0 26px #fff); }
  45% { opacity: 1; } to { filter: brightness(1) drop-shadow(0 8px 10px rgba(20, 0, 45, 0.55)); } }`;

  // ---------- camera and sky ----------
  function skyEls() {
    const q = s => document.querySelector(s);
    return { root: q('#sky'), base: q('#sky .sk-base'), stars: [...document.querySelectorAll('#sky .sk-stars')], aur: q('#sky .sk-aurora'),
      far: q('#sky .d-far'), mid: q('#sky .d-mid'), near: q('#sky .d-near'), front: q('#sky .d-front') };
  }
  function moveSky(t) {
    if (!sky) return;
    // a crane down from the sky with the gift: the layers settle at their own pace (parallax)
    const k = craneK(t), u = st.s;
    const set = (el, y) => { if (el) el.style.transform = y > 0.05 ? `translate3d(0, ${y.toFixed(1)}px, 0)` : ''; };
    set(sky.base, 30 * k * u); sky.stars.forEach(e => set(e, 14 * k * u)); set(sky.aur, 50 * k * u);
    set(sky.far, 110 * k * u); set(sky.mid, 160 * k * u); set(sky.near, 210 * k * u); set(sky.front, 250 * k * u);
    // the aurora leans blue while the gift waits; the night dims for it, and the letters' light gives it back
    if (sky.aur) sky.aur.style.filter = t > 1.6 && t < 5.6 ? `hue-rotate(${(-26 * smooth(1.8, 3.0, t) * (1 - smooth(3.6, 5.4, t))).toFixed(1)}deg)` : '';
    const dim = (0.32 + 0.12 * smooth(T.land, T.pop, t)) * smooth(0, 0.6, t) * (1 - smooth(T.pop + 0.4, T.lock, t));
    sky.root.style.opacity = dim > 0.001 ? (1 - dim).toFixed(3) : '';
    // the camera: a slow push in on the gift while it waits, a recoil when the lid pops (the sky and the canvas together)
    const z = 1 + 0.065 * smooth(T.land - 0.2, T.pop, t) * (1 - ease()['power3.out'](seg(t, T.pop, T.pop + 0.6)));
    const o = `${(st.x + 960 * st.s).toFixed(1)}px ${(st.y + (BASE - 110) * st.s).toFixed(1)}px`;
    for (const el of [sky.root, cv]) { el.style.transformOrigin = o; el.style.transform = z > 1.0005 ? `scale(${z.toFixed(4)})` : ''; }
  }
  function resetSky() {
    if (!sky) return;
    for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars, cv]) if (el) { el.style.transform = ''; el.style.opacity = ''; el.style.filter = ''; el.style.transformOrigin = ''; }
  }

  // ---------- play ----------
  function setup(section) {
    sec = section; sky = skyEls(); resetSky(); size();
    lets = [...split(), ...[...sec.querySelectorAll('.growth .l')].map(el => ({ el, kind: 'l' }))];
    measure(); MOUTH = [960, BASE - BH];
    if (!document.getElementById('op7-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'op7-css', textContent: CSS }));
    lets.forEach(L => { L.home = null; });
    sec.classList.remove('op7'); void sec.offsetWidth; sec.classList.add('op7');
  }
  function teardown() {
    if (sec) {
      sec.classList.remove('op7');
      lets.forEach(L => { for (const p of ['transform', 'opacity', 'filter', 'background-image', '--ia', '--ib']) L.el.style.removeProperty(p); });
      unsplit();
    }
    lets = []; resetSky();
  }
  function tick() {
    const t = (performance.now() - t0) / 1000;
    if (t >= DUR) return stop();
    frame(t); raf = requestAnimationFrame(tick);
  }
  function play(section) {
    stop();
    if (!init()) return;
    setup(section); document.documentElement.classList.add('op-run');
    cv.style.display = 'block'; t0 = performance.now(); tick();
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    if (cv) { cv.style.display = 'none'; R?.clear(); }
    teardown(); document.documentElement.classList.remove('op-run');
    sec = null; // the cover rests as its finished title
  }
  // a covered window pauses rAF: the clock is wall time, so the next frame is simply where the room is;
  // CSS started while hidden may have waited, so put the deck's own pieces back on the same clock
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !raf || !sec) return;
    const ms = performance.now() - t0; sec.getAnimations({ subtree: true }).forEach(a => { a.currentTime = ms; });
  });
  // compile the shaders and build the light while the page is idle, so the first frame of the opening costs nothing
  const warm = () => { if (raf || !init()) return; size(); Q.n = 0; R.compile(scene, cam); G.gift.position.set(0, -300, 0); R.render(scene, cam); R.clear();
    sky = skyEls(); for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) el.style.willChange = 'transform';
    document.querySelectorAll('section.cover img').forEach(i => i.decode?.().catch(() => {})); };
  if (document.readyState === 'complete') (window.requestIdleCallback || setTimeout)(warm); else addEventListener('load', () => (window.requestIdleCallback || setTimeout)(warm));
  return { play, stop, get busy() { return !!raf; }, DUR,
    // frame(t): a still, for checks and renders (it takes over the cover if the opening isn't running)
    frame: t => { if (!init()) return; const s = document.querySelector('section.cover'); if (sec !== s || !lets.length) { cancelAnimationFrame(raf); raf = 0; teardown(); setup(s); } cv.style.display = 'block'; frame(t); } };
})();
