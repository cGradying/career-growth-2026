// The cover's opening, live (about 7 s, the title settled by 9): one WebGL2 layer over the real deck, one clock. Flat, no 3D.
// One idea: a satin ribbon, lilac with a blue reverse, glowing white. It flies in and glides to a stop in the middle
// of the sky, where a bow blooms open on a spring. It holds; then it slips out of its own bow, small now, and as it
// lets go the title is born in a burst of white light. The little ribbon circles the title and pours itself into the
// Santa hat, which lights up in its place. Every frame is a pure function of t; stage px (1920×1080) map through the
// deck's live fit. The deck's logos and title are on the same clock (deck.css .cover.op). Shot list: concepts/intro/shotlist.md.
window.Opening = (() => {
  const DUR = 9.0; // the ribbon is home by 7.0; the deck's last pieces (deck.css) finish by 8.9
  function smooth(a, b, x) { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return p * p * (3 - 2 * p); }
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const io3 = p => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, out3 = p => 1 - (1 - p) ** 3;
  const ioS = p => -(Math.cos(Math.PI * p) - 1) / 2;
  const ICE = [0.92, 0.965, 1], BLUE = [0.26, 0.69, 1], LILAC = [0.78, 0.49, 1];

  let cv, gl, P = {}, buf = {}, ok = null, raf = 0, t0 = 0, sec = null, W = 0, H = 0, dpr = 1;
  let st = { s: 1, x: 0, y: 0 }, sky = null, cam = { z: 1, fx: 0, fy: 0 };

  // ---------- the ribbon's one path (stage px): flight, bow, pull, sash ----------
  const K = [960, 400], SC = 2.6; // the knot; the bow's scale
  const cub = (a, b, c, d) => v => { const m = 1 - v; return [0, 1].map(k => m ** 3 * a[k] + 3 * m * m * v * b[k] + 3 * m * v * v * c[k] + v ** 3 * d[k]); };
  // a loop of the bow, leaning out to side sx, at bloom b (0: folded into the knot, 1: open; it overshoots on a spring)
  const loop = (sx, b = 1) => { const r = (1 - b) * 0.6 * sx, c = Math.cos(r), sn = Math.sin(r);
    const k = [[0, 0], [sx * 52, -70], [sx * 124, -94], [sx * 132, -48], [sx * 138, -8], [sx * 66, -2], [0, 0]].map(([x, y]) => [K[0] + (x * c - y * sn) * SC * b, K[1] + (x * sn + y * c) * SC * b]);
    const a = cub(k[0], k[1], k[2], k[3]), d = cub(k[3], k[4], k[5], k[6]); return v => v < 0.5 ? a(v * 2) : d(v * 2 - 1); };
  const tailOf = (b = 1) => cub(K, [K[0] + 50 * b, K[1] + 70 * b], [K[0] + 120 * b, K[1] + 200 * b], [K[0] + 210 * b, K[1] + 300 * b]);
  // the ribbon's one path (stage px): flight, the bow, then out of the bow, round the title and into the hat
  let PX = [], PY = [], PS = [], MARK = {}, S_K = 0, S_TAIL = 0, S_END = 0, LEN = 0, HAT = [1660, 410];
  function build(hat) {
    const [hx, hy] = HAT = hat;
    const PATH = [
      ['flight', cub([-320, 1020], [120, 760], [330, 170], [760, 170])],
      ['flight', cub([760, 170], [1200, 170], [1640, 300], [1480, 560])],
      ['flight', cub([1480, 560], [1360, 760], [770, 760], [800, 640])],
      ['flight', cub([800, 640], [830, 520], [900, 430], K)],
      ['bow', loop(1)], ['bow', loop(-1)],
      ['tail', tailOf()],
      ['fly', cub([1170, 700], [1270, 840], [560, 900], [330, 700])],                     // it slips out of its bow, low under the title,
      ['fly', cub([330, 700], [150, 560], [170, 225], [520, 172])],                       // up its left side,
      ['fly', cub([520, 172], [900, 118], [hx - 300, hy - 250], [hx - 60, hy - 150])],    // over the top,
      ['fly', cub([hx - 60, hy - 150], [hx + 80, hy - 190], [hx + 90, hy - 30], [hx, hy])]]; // and curls into the hat
    PX = []; PY = []; PS = []; MARK = {}; let s = 0, px = null;
    for (const [kind, f] of PATH) { if (!(kind in MARK)) MARK[kind] = s;
      for (let i = px ? 1 : 0; i <= 600; i++) { const p = f(i / 600); if (px) s += Math.hypot(p[0] - px[0], p[1] - px[1]); PX.push(p[0]); PY.push(p[1]); PS.push(s); px = p; } }
    MARK.end = s; S_K = MARK.bow; S_TAIL = MARK.tail; S_END = MARK.fly; LEN = S_END - S_K + 260; // the ribbon: a 260 px left tail, two loops, the right tail
  }
  build(HAT);
  function at(s) { s = clamp(s, 0, MARK.end); let lo = 0, hi = PS.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (PS[m] < s) lo = m; else hi = m; }
    const u = (s - PS[lo]) / ((PS[hi] - PS[lo]) || 1); return [lerp(PX[lo], PX[hi], u), lerp(PY[lo], PY[hi], u)]; }
  // the clock: it glides in and stops at the knot (2.3), the bow blooms and holds, it lets go (PULL), it is home (HOME)
  const LAND = 2.3, PULL = 4.5, SPAWN = 5.25, HOME = 6.8;
  const bloom = t => { const u = t - LAND + 0.05; return u <= 0 ? 0 : 1 - Math.exp(-5.2 * u) * Math.cos(7.6 * u); };
  function headS(t) {
    if (t < LAND) return S_K * out3(seg(t, 0.1, LAND));
    if (t < PULL) return S_END;
    const p = seg(t, PULL, HOME); return lerp(S_END, MARK.end, 0.35 * ioS(p) + 0.65 * (1 - (1 - p) ** 2.4)); // a yank out of the bow, then a glide home
  }
  // the ribbon shortens as it flies to the hat (small now), and pours into it on arrival
  const tailS = t => t < PULL ? headS(t) - LEN : headS(t) - LEN * lerp(1, 0.3, smooth(PULL, PULL + 1.3, t)) * (1 - smooth(HOME - 0.4, HOME + 0.15, t));
  const thin = t => lerp(1, 0.5, smooth(PULL, PULL + 1.2, t));
  // half-width, and which face shows: c < 0 is its blue reverse (it twists as it flies)
  const width = s => { const c = Math.cos(s * 0.0038 + 1.1); return [34 * (0.22 + 0.78 * Math.abs(c)), c, 0]; };

  // ---------- shaders ----------
  const VS_FULL = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const FS_GLOW = `#version 300 es
precision highp float; out vec4 o; uniform vec2 uRes; uniform float uDpr, uS, uWh; uniform vec4 uGlow, uSeam;
void main(){ vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr, d = (p - uGlow.xy) / uS; float r = length(d * vec2(.8, 1.));
  vec3 L = (vec3(.78,.49,1.) * exp(-r / uGlow.z) * .22 + vec3(.26,.69,1.) * exp(-r / (uGlow.z * .6)) * .55 + vec3(.85,.95,1.) * exp(-r / (uGlow.z * .12)) * .25) * uGlow.w;
  L = mix(L, vec3(.93,.96,1.) * (exp(-r / uGlow.z) * .45 + exp(-r / (uGlow.z * .22)) * .7) * uGlow.w, uWh); // white light
  if (uSeam.w > 0.) { // the title's birth: an anamorphic streak of white light opening outward through it, a white veil over what has opened
    vec2 q = (p - uSeam.xy) / uS; float len = smoothstep(uSeam.z + 140., uSeam.z - 260., abs(q.x)), band = smoothstep(240., 60., abs(q.y));
    L += (vec3(1.) * exp(-abs(q.y) / 3.5) * .9 + vec3(.55,.8,1.) * exp(-abs(q.y) / 26.) * .55) * len * uSeam.w;
    L += vec3(.9,.95,1.) * smoothstep(uSeam.z + 60., uSeam.z * .2, abs(q.x)) * band * .22 * uSeam.w; }
  o = vec4(L, 0.); }`;
  // satin: rounded across its width, darker where the ribbon turns edge-on, a slow sheen running along it
  const VS_RIB = `#version 300 es
in vec2 aP; in float aX, aS, aF, aL, aW; uniform vec2 uRes; out float vX, vS, vF, vL, vW;
void main(){ vX = aX; vS = aS; vF = aF; vL = aL; vW = aW; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_RIB = `#version 300 es
precision highp float; in float vX, vS, vF, vL, vW; uniform float uT, uA, uShadow; out vec4 o;
void main(){ float x = abs(vX), aa = fwidth(vX) * 1.5, edge = 1. - smoothstep(1. - aa, 1., x);
  if (uShadow > .5) { o = vec4(vec3(.02, 0., .06), 1.) * (1. - x * x) * .3 * uA; return; }
  // shot silk: a lilac face, a blue reverse; lit by how square-on it is (the twist), a glint where it faces us, a cyan flash edge-on
  float f = abs(vF), back = smoothstep(.05, -.2, vF), lit = .5 + .5 * vL;
  vec3 deep = mix(vec3(.3, .11, .58), vec3(.1, .17, .55), back), satin = mix(vec3(.7, .43, .97), vec3(.36, .62, 1.), back), pale = mix(vec3(.93, .86, 1.), vec3(.84, .95, 1.), back);
  vec3 c = mix(deep, satin, .25 + .75 * f * (.8 + .2 * lit)) * (.9 + .1 * (1. - x * x));
  c += pale * pow(f, 14.) * .32 * (1. - vW);
  c += vec3(.3, .85, 1.) * exp(-f * f * 40.) * .35 * (1. - vW);                          // the turn, edge-on, flashes cyan
  float sheen = exp(-pow(fract(vS / 1700. - uT * .38) - .5, 2.) * 60.);                 // a slow light sliding along the satin
  c += vec3(.55, .8, 1.) * sheen * (.16 + .12 * vW) * (1. - x * x);
  float fold = .5 + .5 * sin(vX * 6.5 + vS * .005 + sin(vS * .0017) * 2.);              // the sash: long soft folds in the silk,
  c *= mix(1., (.8 + .25 * fold) * mix(1.1, .8, vX * .5 + .5), vW);                     // lit from above, falling off below
  c += vec3(.75, .85, 1.) * vW * pow(fold, 8.) * .12;
  c = mix(c, vec3(.3, .48, .98) * (.7 + .3 * fold), vW * (1. - fold) * .32);            // its folds shimmer blue, like shot silk
  c += vec3(.55, .78, 1.) * smoothstep(.82, 1., x) * .14;                               // a thin cool selvedge
  o = vec4(c, 1.) * edge * uA; }`;
  const VS_LINE = `#version 300 es
in vec2 aP; in float aX, aA; uniform vec2 uRes; out float vX, vA;
void main(){ vX = aX; vA = aA; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_LINE = `#version 300 es
precision highp float; in float vX, vA; uniform float uWh; out vec4 o;
void main(){ float x = vX * vX; o = vec4((vec3(.9,.96,1.) * exp(-x * 30.) * .8 + mix(vec3(.26,.66,1.), vec3(.85,.9,1.), uWh) * exp(-x * 3.5) * .6) * vA, 0.); }`;
  const VS_DOT = `#version 300 es
in vec2 aP; in float aS; in vec4 aC; uniform vec2 uRes; uniform float uDpr; out vec4 vC;
void main(){ vC = aC; gl_PointSize = aS * uDpr; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_DOT = `#version 300 es
precision highp float; in vec4 vC; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = exp(-d * d * 4.5) * (1. - smoothstep(.85, 1., d)); o = vec4(vC.rgb * vC.a * f, 0.); }`;
  // sparks shed by the line: born where the line was at te, they drift, twinkle and fade (closed form in t)
  const VS_SPARK = `#version 300 es
in vec2 aE; in vec2 aV; in vec4 aK; in vec3 aCol;   // aK: te, life, size, phase
uniform vec2 uRes, uO; uniform vec4 uCam; uniform float uT, uS, uDpr; out vec3 vC; out float vA;
void main(){
  float age = uT - aK.x, life = aK.y, k = clamp(age / life, 0., 1.);
  vec2 s = aE + aV * age + vec2(0., 26. * age * age);                 // stage px
  vec2 X = uO + s * uS; X = uCam.xy + (X - uCam.xy) * uCam.z + vec2(uCam.w, 0.);
  vA = (age < 0. || age > life) ? 0. : smoothstep(0., .06, age) * (1. - k) * (1. - k) * (.6 + .4 * sin(uT * 17. + aK.w));
  vC = aCol; gl_PointSize = max(1., aK.z * uS * (1. - .5 * k) * uDpr);
  gl_Position = vec4(X.x / uRes.x * 2. - 1., 1. - X.y / uRes.y * 2., 0., 1.);
}`;
  const FS_SPARK = `#version 300 es
precision highp float; in vec3 vC; in float vA; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = exp(-d * d * 3.5) * (1. - smoothstep(.8, 1., d)); o = vec4(vC * vA * f, 0.); }`;

  function prog(vs, fs) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let k = 0; k < n; k++) { const name = gl.getActiveUniform(p, k).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u, a: name => gl.getAttribLocation(p, name) };
  }
  function vao(pr, layout, data, usage = gl.DYNAMIC_DRAW) {
    const v = gl.createVertexArray(), b = gl.createBuffer(), stride = layout.reduce((s, l) => s + l[1], 0) * 4;
    gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data || 4, usage);
    let off = 0; for (const [name, size] of layout) { const loc = pr.a(name); if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); } off += size * 4; }
    gl.bindVertexArray(null); return { v, b };
  }
  function init() {
    if (ok !== null) return ok;
    try {
      cv = document.createElement('canvas'); cv.id = 'opening'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
      gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: true, alpha: true });
      if (!gl) return (ok = false);
      P.glow = prog(VS_FULL, FS_GLOW); P.rib = prog(VS_RIB, FS_RIB); P.dot = prog(VS_DOT, FS_DOT); P.spark = prog(VS_SPARK, FS_SPARK); P.line = prog(VS_LINE, FS_LINE);
      buf.fx = vao(P.glow, [['a', 2]], new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      buf.rib = vao(P.rib, [['aP', 2], ['aX', 1], ['aS', 1], ['aF', 1], ['aL', 1], ['aW', 1]]);
      buf.dot = vao(P.dot, [['aP', 2], ['aS', 1], ['aC', 4]]);
      buf.spark = vao(P.spark, [['aE', 2], ['aV', 2], ['aK', 4], ['aCol', 3]]); buf.seam = vao(P.spark, [['aE', 2], ['aV', 2], ['aK', 4], ['aCol', 3]]);
      buf.line = vao(P.line, [['aP', 2], ['aX', 1], ['aA', 1]]);
      addEventListener('resize', () => { if (raf) size(); });
      return (ok = true);
    } catch (e) { console.warn('opening: no WebGL2, the cover shows its title', e); return (ok = false); }
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); gl.viewport(0, 0, cv.width, cv.height);
    const r = document.getElementById('deck').getBoundingClientRect(); st = { s: r.width / 1920, x: r.left, y: r.top };
    cam = { z: 1, fx: st.x + 960 * st.s, fy: st.y + 540 * st.s };
    // where the Santa hat rests (stage px; offsets ignore its own animation), so the ribbon flies home to it
    const m = document.querySelector('section.cover .mark'), h = m && m.querySelector('.hat');
    if (h && h.offsetWidth) { const b = m.getBoundingClientRect(); build([(b.left - st.x) / st.s + h.offsetLeft + h.offsetWidth / 2, (b.top - st.y) / st.s + h.offsetTop + h.offsetHeight * 0.55]); }
    sparks();
  }
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- camera and sky ----------
  const scr = (x, y) => [st.x + x * st.s, st.y + y * st.s];
  function skyEls() {
    const q = s => document.querySelector(s);
    return { root: q('#sky'), base: q('#sky .sk-base'), stars: [...document.querySelectorAll('#sky .sk-stars')], aur: q('#sky .sk-aurora'),
      far: q('#sky .d-far'), mid: q('#sky .d-mid'), near: q('#sky .d-near'), front: q('#sky .d-front') };
  }
  function moveSky(t) {
    if (!sky) return;
    // a crane down from the sky: the layers settle at their own pace (parallax) and are home before the star lands
    const k = 1 - io3(seg(t, 0, 2.5)), u = st.s;
    const set = (el, y) => { if (el) el.style.transform = y > 0.05 ? `translate3d(0, ${y.toFixed(1)}px, 0)` : ''; };
    set(sky.base, 30 * k * u); sky.stars.forEach(e => set(e, 14 * k * u)); set(sky.aur, 50 * k * u);
    set(sky.far, 110 * k * u); set(sky.mid, 160 * k * u); set(sky.near, 210 * k * u); set(sky.front, 250 * k * u);
    sky.root.style.transformOrigin = `${cam.fx.toFixed(1)}px ${cam.fy.toFixed(1)}px`;
    const z = cam.z * (1 + 0.04 * k);
    sky.root.style.transform = z !== 1 ? `scale(${z.toFixed(4)})` : '';
    // the night dims while the gift is made, and the open gives it back
    if (sky.aur) sky.aur.style.filter = t > 1.8 && t < 6.6 ? `hue-rotate(${(-28 * smooth(2.0, 3.8, t) * (1 - smooth(4.9, 6.4, t))).toFixed(1)}deg)` : ''; // the aurora leans blue while the bow holds
    const dim = (0.38 + 0.12 * smooth(2.6, 4.2, t)) * out3(seg(t, 0, 0.6)) * (1 - smooth(SPAWN, SPAWN + 1.3, t)); // deepest while the bow holds; the title's light gives it back
    sky.root.style.opacity = dim > 0.001 ? (1 - dim).toFixed(3) : '';
  }
  function resetSky() {
    if (!sky) return;
    for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) { el.style.transform = ''; el.style.transformOrigin = ''; el.style.opacity = ''; el.style.filter = ''; }
  }

  function sparks() {
    const R = rng(2026), out = []; // a fine shimmer off the ribbon's head, in flight and on its way to the hat
    for (let i = 0; i < 900; i++) { const fly = i >= 520, te = fly ? lerp(PULL + 0.25, HOME - 0.05, (i - 520 + R()) / 380) : lerp(0.25, LAND, (i + R()) / 520);
      const h = at(headS(te)), a = R() * Math.PI * 2, sp = 6 + R() * 30, c = R();
      out.push(h[0], h[1], Math.cos(a) * sp, Math.sin(a) * sp * 0.7 + 8, te, 0.7 + R() * 1.2, (fly ? 2.5 : 2.5) + R() * 3.5, R() * 6.3, ...(c < 0.65 ? ICE : c < 0.85 ? BLUE : LILAC)); }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.spark.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW); buf.sparkN = out.length / 11;
    const o2 = []; // the title's birth: sparkles thrown out from the middle across both lines; then a puff where the hat lights
    for (let i = 0; i < 700; i++) { const te = SPAWN + 0.55 * (i + R()) / 700, side = R() < 0.5 ? -1 : 1, x = 960 + side * R() ** 0.7 * 680 * seg(te, SPAWN - 0.05, SPAWN + 0.5), y = 225 + R() * 370, c = R();
      o2.push(x, y, side * (20 + R() * 70), -10 - R() * 40, te, 0.9 + R() * 1.3, 3 + R() * 4.5, R() * 6.3, ...(c < 0.6 ? ICE : c < 0.88 ? BLUE : LILAC)); }
    for (let i = 0; i < 90; i++) { const a = R() * Math.PI * 2, sp = 40 + R() * 160, c = R();
      o2.push(HAT[0], HAT[1], Math.cos(a) * sp, Math.sin(a) * sp, HOME - 0.02 + R() * 0.08, 0.6 + R() * 0.9, 3 + R() * 4, R() * 6.3, ...(c < 0.7 ? ICE : BLUE)); }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.seam.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(o2), gl.STATIC_DRAW); buf.seamN = o2.length / 11;
  }
  // the ribbon as one strip through pts [x, y, s]: [x, y, across, along, facing, light, 0] per vertex; its free ends cut on the bias
  function ribbonPts(out, pts, dy = 0, grow = 1, cut0 = true, cut1 = true) {
    const n = pts.length - 1; if (n < 1) return;
    for (let i = 0; i < n; i++) for (const [j, x] of [[i, 1], [i, -1], [i + 1, 1], [i + 1, 1], [i, -1], [i + 1, -1]]) {
      const p = pts[Math.max(0, j - 1)], q = pts[Math.min(n, j + 1)], dx = q[0] - p[0], dy2 = q[1] - p[1], l = Math.hypot(dx, dy2) || 1, tx = dx / l, ty = dy2 / l;
      const [w, f] = width(pts[j][2]), ww = w * grow * (pts[j][3] ?? 1);
      const bias = (cut0 && j === 0) || (cut1 && j === n) ? x * Math.min(ww, 60) * 0.9 : 0;
      const [X, Y] = scr(pts[j][0] - ty * ww * x + tx * bias, pts[j][1] + tx * ww * x + ty * bias + dy);
      out.push(X, Y, x, pts[j][2], f, -tx * x, 0);
    }
  }
  // its white halo: [x, y, across, alpha]
  function haloPts(out, pts, grow, a) {
    const n = pts.length - 1; if (n < 1) return;
    for (let i = 0; i < n; i++) for (const [j, x] of [[i, 1], [i, -1], [i + 1, 1], [i + 1, 1], [i, -1], [i + 1, -1]]) {
      const p = pts[Math.max(0, j - 1)], q = pts[Math.min(n, j + 1)], dx = q[0] - p[0], dy2 = q[1] - p[1], l = Math.hypot(dx, dy2) || 1, hw = (34 * grow * (pts[j][3] ?? 1)) * 2.4 + 14;
      const fade = Math.min(1, j / 12, (n - j) / 12);
      out.push(...scr(pts[j][0] - dy2 / l * hw * x, pts[j][1] + dx / l * hw * x), x, a * fade);
    }
  }
  const along = (s0, s1, taper = 0) => { const n = Math.max(2, Math.ceil((s1 - s0) / 5)), pts = [];
    for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n); pts.push([...at(s), s, taper ? Math.min(1, (s1 - s) / taper) ** 0.6 : 1]); } return pts; };
  // the bow while it blooms: loops and tail at bloom b, continuing the ribbon's arc length from the knot
  function bowPts(b) {
    const parts = [loop(1, b), loop(-1, b), tailOf(b)], pts = []; let s = S_K, px = null, sTail = 0;
    parts.forEach((f, k) => { if (k === 2) sTail = s; for (let i = px ? 1 : 0; i <= 90; i++) { const p = f(i / 90); if (px) s += Math.hypot(p[0] - px[0], p[1] - px[1]) / Math.max(b, 0.05); pts.push([p[0], p[1], s]); px = p; } });
    return { pts, sTail };
  }
  const glowAt = (x, y, r, a, wh) => { if (a <= 0.001) return; const u = P.glow.u; gl.uniform4f(u.uGlow, ...scr(x, y), r, a); gl.uniform1f(u.uWh, wh); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ---------- one frame ----------
  function frame(t, still) {
    if (!still) moveSky(t);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    const sh = headS(t), s0 = Math.max(0, tailS(t)), b = bloom(t), g = thin(t), blooming = t >= LAND && t < PULL;

    // light: behind the bow while it blooms and holds (it breathes once); the title's birth; the hat lighting up
    gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.glow.p); const gu = P.glow.u;
    gl.uniform2f(gu.uRes, W, H); gl.uniform1f(gu.uDpr, dpr); gl.uniform1f(gu.uS, st.s); gl.uniform4f(gu.uSeam, 0, 0, 0, 0); gl.bindVertexArray(buf.fx.v);
    const breath = Math.exp(-(((t - 4.05) / 0.3) ** 2)) * 0.6;
    glowAt(K[0], K[1] - 90, 260 + 120 * breath, (smooth(LAND - 0.2, LAND + 0.8, t) * 0.75 + breath) * (1 - smooth(PULL, PULL + 0.7, t)), 0.25);
    const birth = smooth(SPAWN - 0.2, SPAWN + 0.1, t) * (1 - smooth(SPAWN + 0.2, SPAWN + 1.6, t));
    glowAt(960, 405, 380 + 260 * seg(t, SPAWN - 0.2, SPAWN + 1.2), birth * 0.8, 1);
    const op = seg(t, SPAWN - 0.05, SPAWN + 1.2), edge = 80 + (1 - (1 - op) ** 3) * 720; // in step with deck.css op-spawn's soft mask
    const lightA = seg(t, SPAWN - 0.1, SPAWN + 0.08) * (1 - smooth(SPAWN + 0.35, SPAWN + 1.1, t));
    if (lightA > 0) { gl.uniform4f(gu.uGlow, 0, 0, 1, 0); gl.uniform4f(gu.uSeam, ...scr(960, 405), edge, lightA); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.uniform4f(gu.uSeam, 0, 0, 0, 0); }
    glowAt(HAT[0], HAT[1], 120, Math.exp(-(((t - HOME - 0.05) / 0.22) ** 2)) * 1.4 + smooth(HOME - 0.6, HOME, t) * (1 - smooth(HOME, HOME + 0.8, t)) * 0.5, 1);

    // the ribbon: white halo, shadow, satin; the knot over its crossing
    const pts = blooming ? along(s0, S_K) : along(s0, sh, t > PULL ? 160 * smooth(HOME - 0.6, HOME, t) : 0);
    const bow = blooming && b > 0.001 ? bowPts(b) : null;
    if (bow) pts.push(...bow.pts.slice(1));
    if (pts.length > 1 && sh - s0 > 2) {
      const hal = []; haloPts(hal, pts, g, 0.34 + 0.2 * smooth(PULL, PULL + 0.8, t));
      gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.line.p); gl.uniform2f(P.line.u.uRes, W, H); gl.uniform1f(P.line.u.uWh, 0.85);
      gl.bindVertexArray(buf.line.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.line.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(hal), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, hal.length / 4);
      const d = [], sd = []; ribbonPts(d, pts, 0, g); ribbonPts(sd, pts, 22, 1.2 * g);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.rib.p); const ru = P.rib.u;
      gl.uniform2f(ru.uRes, W, H); gl.uniform1f(ru.uT, t); gl.uniform1f(ru.uA, 1);
      gl.bindVertexArray(buf.rib.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.rib.b);
      gl.uniform1f(ru.uShadow, 1); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sd), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, sd.length / 7);
      gl.uniform1f(ru.uShadow, 0); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, d.length / 7);
      const kp = bow ? bow.pts.filter(p => Math.abs(p[2] - bow.sTail) < 24) : s0 < S_K - 20 && sh >= S_END ? along(S_TAIL - 24, S_TAIL + 24) : [];
      if (kp.length > 1) { const k = []; ribbonPts(k, kp, 0, 1.3 * g, false, false); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(k), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, k.length / 7); }
    }
    // a strand of blue light weaving round the ribbon in flight, and round the little ribbon on its way to the hat
    const sa = seg(t, 0.3, 0.8) * (1 - smooth(LAND, LAND + 0.6, t)) + smooth(PULL + 0.3, PULL + 0.8, t) * (1 - smooth(HOME - 0.4, HOME, t));
    if (sa > 0.001) {
      const eh = headS(t - 0.12), e0 = Math.max(t > PULL ? S_END : 0, eh - 1500), n = 90, gg = [], amp = 46 * g;
      const sp = []; for (let i = 0; i <= n; i++) { const s2 = lerp(e0, eh, i / n), p = at(s2), q = at(s2 + 4), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, w = Math.sin(s2 * 0.0062 - t * 2.4) * amp;
        sp.push([p[0] - (q[1] - p[1]) / l * w, p[1] + (q[0] - p[0]) / l * w, Math.sin(Math.PI * i / n) ** 0.7]); }
      for (let i = 0; i < n; i++) for (const [j, x] of [[i, 1], [i, -1], [i + 1, 1], [i + 1, 1], [i, -1], [i + 1, -1]]) {
        const p = sp[Math.max(0, j - 1)], q = sp[Math.min(n, j + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, hw = 15 * (0.4 + 0.6 * sp[j][2]);
        gg.push(...scr(sp[j][0] - dy / l * hw * x, sp[j][1] + dx / l * hw * x), x, sp[j][2] * sa); }
      gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.line.p); gl.uniform2f(P.line.u.uRes, W, H); gl.uniform1f(P.line.u.uWh, 0);
      gl.bindVertexArray(buf.line.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.line.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gg), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, gg.length / 4);
    }
    // a small white light at the ribbon's head while it flies
    const ha = seg(t, 0.2, 0.5) * (1 - seg(t, LAND - 0.3, LAND)) + seg(t, PULL + 0.3, PULL + 0.6) * (1 - seg(t, HOME - 0.05, HOME + 0.1));
    if (ha > 0) { const [hx, hy] = scr(...at(sh)); gl.blendFunc(gl.ONE, gl.ONE); const dots = [hx, hy, 150 * st.s, ...BLUE, 0.4 * ha, hx, hy, 46 * st.s, ...ICE, 0.95 * ha];
      gl.useProgram(P.dot.p); gl.uniform2f(P.dot.u.uRes, W, H); gl.uniform1f(P.dot.u.uDpr, dpr); gl.bindVertexArray(buf.dot.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.dot.b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dots), gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, 2); }
    // sparkles: off the head; and the title's birth and the hat's
    gl.blendFunc(gl.ONE, gl.ONE); const spg = P.spark; gl.useProgram(spg.p); gl.uniform2f(spg.u.uRes, W, H); gl.uniform2f(spg.u.uO, st.x, st.y);
    gl.uniform4f(spg.u.uCam, cam.fx, cam.fy, 1, 0); gl.uniform1f(spg.u.uT, t); gl.uniform1f(spg.u.uS, st.s); gl.uniform1f(spg.u.uDpr, dpr);
    if (buf.sparkN) { gl.bindVertexArray(buf.spark.v); gl.drawArrays(gl.POINTS, 0, buf.sparkN); }
    if (t > SPAWN - 0.1 && buf.seamN) { gl.bindVertexArray(buf.seam.v); gl.drawArrays(gl.POINTS, 0, buf.seamN); }
    gl.bindVertexArray(null);
  }

  // ---------- run ----------
  // ?diag: what this browser is really doing (renderer, frame rate, time), to compare with the rendered preview
  let diag = null, fN = 0, fT = 0, fps = 0;
  function showDiag(t) {
    if (!/[?&]diag\b/.test(location.search)) return;
    if (!diag) { diag = Object.assign(document.createElement('div'), { id: 'op-diag' }); Object.assign(diag.style, { position: 'fixed', left: '10px', top: '10px', zIndex: 9, font: '12px/1.4 ui-monospace, monospace', color: '#fff', background: 'rgba(0,0,0,.7)', padding: '6px 9px', borderRadius: '6px', pointerEvents: 'none', whiteSpace: 'pre' }); document.body.append(diag); }
    fN++; const now = performance.now(); if (now - fT > 500) { fps = Math.round(fN * 1000 / (now - fT)); fN = 0; fT = now; }
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    diag.textContent = `opening ${t.toFixed(2)} / ${DUR.toFixed(1)} s · ${fps} fps · dpr ${dpr} · ${W}×${H}\n${r}`;
  }
  function tick() {
    const t = (performance.now() - t0) / 1000; showDiag(t);
    if (t >= DUR) return stop();
    frame(t); raf = requestAnimationFrame(tick);
  }
  function play(section) {
    stop();
    if (!init()) return;
    sec = section; sky = skyEls(); resetSky(); size();
    // the deck's own pieces (deck.css .cover.op) get their times from here, the one clock
    for (const [k, v] of Object.entries({ '--t-seal': 0.25, '--d-seal': 0.6, '--t-chip': 0.45, '--d-chip': 0.8, '--t-word': 0.65, '--d-word': 0.9,
      '--t-spawn': SPAWN - 0.05, '--t-hat': HOME - 0.08, '--t-ice': HOME + 0.25, '--t-tag': HOME + 0.35, '--t-meta': HOME + 0.7, '--t-alf': HOME + 1.0 })) sec.style.setProperty(k, v + 's');
    sec.classList.remove('op'); void sec.offsetWidth; sec.classList.add('op'); document.documentElement.classList.add('op-run');
    cv.style.display = 'block'; t0 = performance.now(); tick();
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    if (cv) { cv.style.display = 'none'; gl?.clear(gl.COLOR_BUFFER_BIT); }
    resetSky(); document.documentElement.classList.remove('op-run');
    sec?.classList.remove('op'); sec = null; // the cover rests as its finished title (where every animation ends)
  }
  // a covered window pauses rAF: the clock is wall time, so the next frame is simply where the room is;
  // CSS started while hidden may have waited, so put the deck's own pieces back on the same clock
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !raf || !sec) return;
    const ms = performance.now() - t0; sec.getAnimations({ subtree: true }).forEach(a => { a.currentTime = ms; });
  });
  // compile every shader and fill the buffers while the page is idle, so the first frame of the opening costs nothing
  const warm = () => { if (raf || !init()) return; size(); frame(3.0, true); frame(5.6, true); gl.finish(); gl.clear(gl.COLOR_BUFFER_BIT);
    sky = skyEls(); for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) el.style.willChange = 'transform'; // the crane's layers, kept on the GPU
    document.querySelectorAll('section.cover img').forEach(i => i.decode?.().catch(() => {})); }; // and the cover's pictures, decoded before they're needed
  if (document.readyState === 'complete') (window.requestIdleCallback || setTimeout)(warm); else addEventListener('load', () => (window.requestIdleCallback || setTimeout)(warm));
  return { play, stop, get busy() { return !!raf; }, DUR,
    frame: t => { if (init()) { sky = sky || skyEls(); size(); cv.style.display = 'block'; frame(t); } } }; // frame(t): a still, for checks and renders
})();
