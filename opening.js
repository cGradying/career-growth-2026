// The cover's opening, live (about 8 s, the title settling by 10): one WebGL2 layer over the real deck, driven by one clock. Flat, no 3D.
// One idea: a satin ribbon. It flies in, sweeps across the night and ties a bow in the middle of the sky; it holds;
// then it is pulled. Everything slides along one path, so the bow undoes itself as the ribbon runs through it, and
// as it crosses the title it unfurls into a broad sash that slides away: the title was under it all along.
// The deck's own logos and title are on the same clock (deck.css .cover.op; the title's reveal is clipped from here).
// Every frame is a pure function of t. Stage px (1920×1080) map through the deck's live fit. Shot list: concepts/intro/shotlist.md.
window.Opening = (() => {
  const DUR = 9.4; // the ribbon is gone by 8.2; the seam's sparkles settle by 9.4
  function smooth(a, b, x) { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return p * p * (3 - 2 * p); }
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const io3 = p => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, out3 = p => 1 - (1 - p) ** 3;
  const ioS = p => -(Math.cos(Math.PI * p) - 1) / 2;
  const ICE = [0.92, 0.965, 1], BLUE = [0.26, 0.69, 1], LILAC = [0.78, 0.49, 1];

  let cv, gl, P = {}, buf = {}, ok = null, raf = 0, t0 = 0, sec = null, W = 0, H = 0, dpr = 1;
  let st = { s: 1, x: 0, y: 0 }, sky = null, cam = { z: 1, fx: 0, fy: 0 }, words = [];

  // ---------- the ribbon's one path (stage px): flight, bow, pull, sash ----------
  const K = [960, 400], SC = 2.6, SASH = 232, YS = 405; // the knot; the bow's scale; the sash's half-width (covers the title)
  const cub = (a, b, c, d) => v => { const m = 1 - v; return [0, 1].map(k => m ** 3 * a[k] + 3 * m * m * v * b[k] + 3 * m * v * v * c[k] + v ** 3 * d[k]); };
  const loop = sx => { const k = [[0, 0], [sx * 40, -74], [sx * 122, -92], [sx * 130, -46], [sx * 138, -6], [sx * 62, 4], [0, 0]].map(([x, y]) => [K[0] + x * SC, K[1] + y * SC]);
    const a = cub(k[0], k[1], k[2], k[3]), b = cub(k[3], k[4], k[5], k[6]); return v => v < 0.5 ? a(v * 2) : b(v * 2 - 1); };
  const PATH = [
    ['flight', cub([-320, 1020], [120, 760], [330, 170], [760, 170])],
    ['flight', cub([760, 170], [1200, 170], [1640, 300], [1480, 560])],
    ['flight', cub([1480, 560], [1360, 760], [770, 760], [800, 640])],
    ['flight', cub([800, 640], [830, 520], [900, 430], K)],
    ['bow', loop(-1)], ['bow', loop(1)],
    ['tail', cub(K, [1010, 470], [1080, 600], [1170, 700])],
    ['pull', cub([1170, 700], [1250, 820], [600, 960], [-150, 900])],        // pulled away low and out to the left...
    ['pull', cub([-150, 900], [-600, 860], [-700, YS], [-300, YS])],         // ...where, out of sight, it opens into a broad sash
    ['sash', cub([-300, YS], [800, YS], [1900, YS], [3000, YS])]];          // that slides back across the title
  const PX = [], PY = [], PS = [], MARK = {}; // the path sampled at ~2 px, with its arc length
  { let s = 0, px = null;
    for (const [kind, f] of PATH) { if (!(kind in MARK)) MARK[kind] = s;
      for (let i = px ? 1 : 0; i <= 600; i++) { const p = f(i / 600); if (px) s += Math.hypot(p[0] - px[0], p[1] - px[1]); PX.push(p[0]); PY.push(p[1]); PS.push(s); px = p; } }
    MARK.end = s; }
  const S_K = MARK.bow, S_TAIL = MARK.tail, S_END = MARK.pull, S_SASH = MARK.sash, LEN = S_END - S_K + 260; // the ribbon: a 260 px left tail, two loops, the right tail
  function at(s) { s = clamp(s, 0, MARK.end); let lo = 0, hi = PS.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (PS[m] < s) lo = m; else hi = m; }
    const u = (s - PS[lo]) / ((PS[hi] - PS[lo]) || 1); return [lerp(PX[lo], PX[hi], u), lerp(PY[lo], PY[hi], u)]; }
  // where the ribbon's head is along the path at time t
  const V = 2500, A = 0.5, PULL = 5.0; // the pull: accelerates for A s, then slides at V px/s
  function headS(t) {
    if (t < 2.4) return lerp(0, S_K, ioS(seg(t, 0.12, 2.4)));
    if (t < PULL) return lerp(S_K, S_END, ioS(seg(t, 2.4, 3.9)));
    const u = t - PULL; return S_END + (u < A ? V * u * u / (2 * A) : V * (u - A / 2));
  }
  // half-width, how square-on the satin faces us (it twists as it flies), and how far it has unfurled into the sash
  const width = s => { const sash = smooth(S_SASH - 650, S_SASH - 60, s), c = lerp(Math.cos(s * 0.0038 + 1.1), 1, sash); // c < 0: its blue reverse faces us
    return [lerp(34 * (0.22 + 0.78 * Math.abs(c)), SASH, sash), c, sash]; };

  // ---------- shaders ----------
  const VS_FULL = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const FS_GLOW = `#version 300 es
precision highp float; out vec4 o; uniform vec2 uRes; uniform float uDpr, uS; uniform vec4 uGlow, uSeam;
void main(){ vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr, d = (p - uGlow.xy) / uS; float r = length(d * vec2(.8, 1.));
  vec3 L = (vec3(.78,.49,1.) * exp(-r / uGlow.z) * .22 + vec3(.26,.69,1.) * exp(-r / (uGlow.z * .6)) * .55 + vec3(.85,.95,1.) * exp(-r / (uGlow.z * .12)) * .25) * uGlow.w;
  if (uSeam.w > 0.) { // the seam: a line of blue-white light riding the sash's trailing edge, washing back over what it has uncovered
    vec2 q = (p - uSeam.xy) / uS; float band = smoothstep(uSeam.z + 40., uSeam.z - 30., abs(q.y));
    L += (vec3(.85,.95,1.) * exp(-abs(q.x) / 6.) * 1.1 + vec3(.26,.69,1.) * exp(-abs(q.x) / 34.) * .7 + vec3(.3,.6,1.) * exp(-max(-q.x, 0.) / 300.) * step(q.x, 0.) * .26) * band * uSeam.w; }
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
precision highp float; in float vX, vA; out vec4 o;
void main(){ float x = vX * vX; o = vec4((vec3(.85,.95,1.) * exp(-x * 30.) * .8 + vec3(.26,.66,1.) * exp(-x * 3.5) * .6) * vA, 0.); }`;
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
      sparks(); addEventListener('resize', () => { if (raf) size(); });
      return (ok = true);
    } catch (e) { console.warn('opening: no WebGL2, the cover shows its title', e); return (ok = false); }
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); gl.viewport(0, 0, cv.width, cv.height);
    const r = document.getElementById('deck').getBoundingClientRect(); st = { s: r.width / 1920, x: r.left, y: r.top };
    cam = { z: 1, fx: st.x + 960 * st.s, fy: st.y + 540 * st.s };
    // the title's two lines, in stage px (their own px: the deck scales by transform), for the reveal behind the sash
    words = sec ? [...sec.querySelectorAll('.mark .career, .mark .growth')].map(el => { const b = el.getBoundingClientRect(); return { el, l: (b.left - st.x) / st.s, r: (b.right - st.x) / st.s }; }) : [];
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
    if (sky.aur) sky.aur.style.filter = t > 2 && t < 8.6 ? `hue-rotate(${(-28 * smooth(2.4, 4.4, t) * (1 - smooth(6.9, 8.5, t))).toFixed(1)}deg)` : '';
    const dim = (0.38 + 0.12 * smooth(3.2, 4.8, t)) * out3(seg(t, 0, 0.6)) * (1 - smooth(6.8, 8.0, t)); // deepest while the bow holds; the reveal gives it back
    sky.root.style.opacity = dim > 0.001 ? (1 - dim).toFixed(3) : '';
  }
  function resetSky() {
    if (!sky) return;
    for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) { el.style.transform = ''; el.style.transformOrigin = ''; el.style.opacity = ''; el.style.filter = ''; }
  }

  function sparks() { // a fine shimmer shed by the ribbon's head in flight and while it ties the bow
    const R = rng(2026), N = 700, out = new Float32Array(N * 11); let n = 0;
    for (let i = 0; i < N; i++) {
      const te = 0.25 + (3.9 - 0.25) * (i + R()) / N, h = at(headS(te)), a = R() * Math.PI * 2, sp = 6 + R() * 30, c = R();
      out.set([h[0], h[1], Math.cos(a) * sp, Math.sin(a) * sp * 0.7 + 8, te, 0.7 + R() * 1.2, 2.5 + R() * 3.5, R() * 6.3, ...(c < 0.6 ? ICE : c < 0.85 ? LILAC : BLUE)], n * 11); n++;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.spark.b); gl.bufferData(gl.ARRAY_BUFFER, out.subarray(0, n * 11), gl.STATIC_DRAW); buf.sparkN = n;
    // and fine blue sparkles shed off the sash's trailing edge as it uncovers the title
    const o2 = new Float32Array(900 * 11); let m = 0;
    for (let i = 0; i < 900; i++) {
      const te = 6.9 + 1.3 * (i + R()) / 900, x = at(headS(te) - LEN)[0]; if (x < -50 || x > 1970) continue; const a = R() * Math.PI * 2, sp = 10 + R() * 40, c = R();
      o2.set([x + (R() - 0.5) * 16, YS + (R() - 0.5) * 2 * SASH, -40 - R() * 60 + Math.cos(a) * sp, Math.sin(a) * sp - 14, te, 0.9 + R() * 1.2, 3.5 + R() * 4.5, R() * 6.3, ...(c < 0.55 ? ICE : c < 0.9 ? BLUE : LILAC)], m * 11); m++;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.seam.b); gl.bufferData(gl.ARRAY_BUFFER, o2.subarray(0, m * 11), gl.STATIC_DRAW); buf.seamN = m;
  }
  // the ribbon from arc length s0 to s1 as one strip: [x, y, across, along, facing, light] per vertex
  // both ends are cut on the bias, like a ribbon's; the sash's edges ripple a little as it slides
  function ribbon(out, s0, s1, dy = 0, grow = 1, t = 0, cut = true) {
    const n = Math.max(2, Math.ceil((s1 - s0) / 5)), pts = [];
    for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n); pts.push([...at(s), s]); }
    for (let i = 0; i < n; i++) for (const [j, x] of [[i, 1], [i, -1], [i + 1, 1], [i + 1, 1], [i, -1], [i + 1, -1]]) {
      const p = pts[Math.max(0, j - 1)], q = pts[Math.min(n, j + 1)], dx = q[0] - p[0], dy2 = q[1] - p[1], l = Math.hypot(dx, dy2) || 1, tx = dx / l, ty = dy2 / l, nx = -ty, ny = tx;
      const [w, f, sa] = width(pts[j][2]), ww = w * grow * (1 + 0.04 * sa * Math.sin(pts[j][2] * 0.011 - t * 7 + x * 1.7));
      const bias = cut && (j === 0 || j === n) ? x * Math.min(ww, 60) * 0.9 : 0;
      const [X, Y] = scr(pts[j][0] + nx * ww * x + tx * bias, pts[j][1] + ny * ww * x + ty * bias + dy);
      out.push(X, Y, x, pts[j][2], f, -ny * x, sa);
    }
  }

  // ---------- one frame ----------
  function frame(t, still) {
    if (!still) moveSky(t);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    const sh = headS(t), s0 = Math.max(0, sh - LEN), s1 = Math.max(0, sh);

    // a soft light gathers behind the bow while it is tied and held, and breathes once before the pull
    gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.glow.p); const gu = P.glow.u;
    gl.uniform2f(gu.uRes, W, H); gl.uniform1f(gu.uDpr, dpr); gl.uniform1f(gu.uS, st.s);
    const breath = Math.exp(-(((t - 4.6) / 0.32) ** 2)) * 0.6;
    gl.uniform4f(gu.uGlow, ...scr(K[0], K[1] - 90), 260 + 120 * breath, (smooth(2.2, 3.9, t) * 0.75 + breath) * (1 - smooth(PULL + 0.1, PULL + 0.9, t)));
    gl.uniform4f(gu.uSeam, 0, 0, 0, 0); gl.bindVertexArray(buf.fx.v); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // the ribbon: its shadow, then the satin; the bow breathes a little while it holds
    if (s1 > s0 + 2 && at(s0)[0] < 1920 + 400) {
      const d = []; ribbon(d, s0, s1, 0, 1, t); const sd = []; ribbon(sd, s0, s1, 22, 1.2, t);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.rib.p); const ru = P.rib.u;
      gl.uniform2f(ru.uRes, W, H); gl.uniform1f(ru.uT, t); gl.uniform1f(ru.uA, 1);
      gl.bindVertexArray(buf.rib.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.rib.b);
      gl.uniform1f(ru.uShadow, 1); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sd), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, sd.length / 7);
      gl.uniform1f(ru.uShadow, 0); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, d.length / 7);
      // the knot over the crossing, while the bow is whole
      if (s0 < S_K - 20 && s1 > S_TAIL + 30) { const k = []; const base = S_TAIL - 24; ribbon(k, base, base + 48, 0, 1.3, t, false); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(k), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, k.length / 7); }
    }
    // a strand of blue light weaving round the ribbon while it flies and ties, a little behind it; it fades into the bow
    const sa = seg(t, 0.3, 0.8) * (1 - smooth(3.5, 4.4, t));
    if (sa > 0) {
      const eh = headS(t - 0.12), e0 = Math.max(0, eh - 1500), n = 90, g = [];
      const pts = []; for (let i = 0; i <= n; i++) { const s2 = lerp(e0, eh, i / n), p = at(s2), q = at(s2 + 4), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, w = Math.sin(s2 * 0.0062 - t * 2.4) * 46;
        pts.push([p[0] - (q[1] - p[1]) / l * w, p[1] + (q[0] - p[0]) / l * w, Math.sin(Math.PI * i / n) ** 0.7]); }
      for (let i = 0; i < n; i++) for (const [j, x] of [[i, 1], [i, -1], [i + 1, 1], [i + 1, 1], [i, -1], [i + 1, -1]]) {
        const p = pts[Math.max(0, j - 1)], q = pts[Math.min(n, j + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, hw = 15 * (0.4 + 0.6 * pts[j][2]);
        g.push(...scr(pts[j][0] - dy / l * hw * x, pts[j][1] + dx / l * hw * x), x, pts[j][2] * sa); }
      gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.line.p); gl.uniform2f(P.line.u.uRes, W, H);
      gl.bindVertexArray(buf.line.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.line.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, g.length / 4);
    }
    // a small light at the ribbon's head while it flies and ties
    const ha = seg(t, 0.2, 0.5) * (1 - seg(t, 3.6, 3.9));
    if (ha > 0) { const [hx, hy] = scr(...at(sh)); gl.blendFunc(gl.ONE, gl.ONE); const dots = [hx, hy, 150 * st.s, ...BLUE, 0.45 * ha, hx, hy, 40 * st.s, ...ICE, 0.8 * ha];
      gl.useProgram(P.dot.p); gl.uniform2f(P.dot.u.uRes, W, H); gl.uniform1f(P.dot.u.uDpr, dpr); gl.bindVertexArray(buf.dot.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.dot.b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dots), gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, 2); }
    if (t > 0.25 && t < 5.6 && buf.sparkN) {
      gl.blendFunc(gl.ONE, gl.ONE); const sp = P.spark; gl.useProgram(sp.p); gl.uniform2f(sp.u.uRes, W, H); gl.uniform2f(sp.u.uO, st.x, st.y);
      gl.uniform4f(sp.u.uCam, cam.fx, cam.fy, 1, 0); gl.uniform1f(sp.u.uT, t); gl.uniform1f(sp.u.uS, st.s); gl.uniform1f(sp.u.uDpr, dpr);
      gl.bindVertexArray(buf.spark.v); gl.drawArrays(gl.POINTS, 0, buf.sparkN);
    }
    // the seam, over the silk: light on the sash's trailing edge as it uncovers the title
    const tailS = sh - LEN, tx = at(Math.max(0, tailS))[0], seam = tailS > S_SASH - 40 ? seg(tx, -200, 150) * (1 - seg(tx, 1750, 2050)) : 0;
    if (seam > 0) { gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.glow.p); gl.uniform4f(gu.uGlow, 0, 0, 1, 0); gl.uniform4f(gu.uSeam, ...scr(tx, YS), SASH, seam);
      gl.bindVertexArray(buf.fx.v); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (t > 6.85 && t < 10 && buf.seamN) {
      gl.blendFunc(gl.ONE, gl.ONE); const sp = P.spark; gl.useProgram(sp.p); gl.uniform2f(sp.u.uRes, W, H); gl.uniform2f(sp.u.uO, st.x, st.y);
      gl.uniform4f(sp.u.uCam, cam.fx, cam.fy, 1, 0); gl.uniform1f(sp.u.uT, t); gl.uniform1f(sp.u.uS, st.s); gl.uniform1f(sp.u.uDpr, dpr);
      gl.bindVertexArray(buf.seam.v); gl.drawArrays(gl.POINTS, 0, buf.seamN);
    }
    gl.bindVertexArray(null);
    reveal(sh);
  }
  // the title is under the sash: each line shows only left of the sash's head (always inside the satin), then whole
  function reveal(sh) {
    const hx = sh > S_SASH ? at(sh)[0] - 90 : -1e4, tx = at(Math.max(0, sh - LEN))[0];
    for (const w of words) {
      const done = sh - LEN > S_SASH && tx > w.r + 40;
      w.el.style.clipPath = done ? '' : `inset(-60% ${Math.max(-40, w.r - Math.max(w.l - 40, hx)).toFixed(1)}px -60% -40px)`;
    }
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
      '--t-hat': 7.9, '--t-ice': 8.1, '--t-tag': 8.3, '--t-meta': 8.6, '--t-alf': 9.1 })) sec.style.setProperty(k, v + 's');
    sec.classList.remove('op'); void sec.offsetWidth; sec.classList.add('op'); document.documentElement.classList.add('op-run');
    cv.style.display = 'block'; t0 = performance.now(); tick();
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    if (cv) { cv.style.display = 'none'; gl?.clear(gl.COLOR_BUFFER_BIT); }
    resetSky(); document.documentElement.classList.remove('op-run'); words.forEach(w => { w.el.style.clipPath = ''; }); words = [];
    sec?.classList.remove('op'); sec = null; // the cover rests as its finished title (where every animation ends)
  }
  // a covered window pauses rAF: the clock is wall time, so the next frame is simply where the room is;
  // CSS started while hidden may have waited, so put the deck's own pieces back on the same clock
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !raf || !sec) return;
    const ms = performance.now() - t0; sec.getAnimations({ subtree: true }).forEach(a => { a.currentTime = ms; });
  });
  // compile every shader and fill the buffers while the page is idle, so the first frame of the opening costs nothing
  const warm = () => { if (raf || !init()) return; size(); frame(4.4, true); frame(6.5, true); gl.finish(); gl.clear(gl.COLOR_BUFFER_BIT);
    sky = skyEls(); for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) el.style.willChange = 'transform'; // the crane's layers, kept on the GPU
    document.querySelectorAll('section.cover img').forEach(i => i.decode?.().catch(() => {})); }; // and the cover's pictures, decoded before they're needed
  if (document.readyState === 'complete') (window.requestIdleCallback || setTimeout)(warm); else addEventListener('load', () => (window.requestIdleCallback || setTimeout)(warm));
  return { play, stop, get busy() { return !!raf; }, DUR,
    frame: t => { if (init()) { sky = sky || skyEls(); size(); cv.style.display = 'block'; frame(t); } } }; // frame(t): a still, for checks and renders
})();
