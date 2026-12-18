// The cover's opening, live (about 10 s): one WebGL2 layer over the real deck, driven by one clock.
// One idea: a single star. It falls into the valley, draws a gift in light, wraps it in its ribbon and ties the bow;
// the gift opens, and its light rises and writes CAREER GROWTH, coming to rest on the hat.
// The camera moves the deck's own sky (#sky planes); the deck's own logos and title arrive by CSS (deck.css, .cover.op)
// on the same clock. Every frame is a pure function of t. Stage px (1920×1080) map through the deck's live fit,
// so it fills any window. Shot list: concepts/intro/shotlist.md.
window.Opening = (() => {
  const DUR = 10.4;
  function smooth(a, b, x) { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return p * p * (3 - 2 * p); }
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const io3 = p => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, out3 = p => 1 - (1 - p) ** 3;
  const ioS = p => -(Math.cos(Math.PI * p) - 1) / 2;
  const ICE = [0.92, 0.965, 1], BLUE = [0.26, 0.69, 1], CYAN = [0.22, 0.9, 1], LILAC = [0.78, 0.49, 1], BOW = [0.81, 0.37, 0.97];
  const STAR = [960, 150]; // where the star kindles, in stage px
  const OPEN = 6.6;        // the moment the lid lifts

  let cv, gl, P = {}, buf = {}, ok = null, raf = 0, t0 = 0, sec = null, W = 0, H = 0, dpr = 1;
  let st = { s: 1, x: 0, y: 0 }, ground = 862, sky = null;

  // ---------- shaders ----------
  const VS_FULL = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  // full-screen light: the star, light leaking under the lid, the open (pillar, rays, glow), one ring on the snow, a flash
  const FS_FX = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 uRes; uniform float uDpr, uT, uS, uRays, uFlash, uPw; uniform vec4 uSpark, uBeam, uOpen, uShock; uniform vec2 uShockA;
const vec3 ICE = vec3(.92,.965,1.), BLUE = vec3(.26,.69,1.);
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr; vec3 L = vec3(0.);
  if (uSpark.z > 0.) { // the star: a core, a halo, a thin anamorphic streak, a slow four-point glint
    vec2 d = (p - uSpark.xy) / uS; float r = length(d), on = uSpark.z, f = uSpark.w;
    L += ICE * exp(-r * r / pow(5. + 30. * f, 2.)) * on * 1.1 + BLUE * exp(-r / (24. + 120. * f)) * .55 * on;
    L += BLUE * exp(-abs(d.y) / (2. + 6. * f)) * exp(-abs(d.x) / (160. + 700. * f)) * on * .8;
    float an = atan(d.y, d.x) + uT * .35; L += ICE * pow(abs(cos(an * 2.)), 90.) * exp(-r / (40. + 260. * f)) * on * .8;
  }
  if (uBeam.z > 0.) { // light breaking out under the lid
    vec2 d = (p - uBeam.xy) / uS; float r = length(d), an = atan(-d.y, d.x);
    float up = smoothstep(10., -30., d.y), rays = pow(abs(sin(an * 11. + 1.3)), 16.);
    L += (ICE * .55 + BLUE * .7) * rays * up * exp(-r / (560. * uBeam.z + 1.)) * uBeam.z * smoothstep(0., 60., r);
    L += BLUE * exp(-length(d * vec2(1., 3.2)) / (320. * uBeam.z + 1.)) * uBeam.z * .55;
  }
  if (uOpen.z > 0.) { // the open: a pillar, god rays, a glow
    vec2 d = (p - uOpen.xy) / uS; float e = uOpen.z * uOpen.w, x = abs(d.x) / uPw, r = length(d);
    L += (ICE * exp(-x * x * 7.) * 1.2 + BLUE * exp(-x * x * 1.1) * .42) * e * smoothstep(30., -80., d.y) * smoothstep(-640., -300., d.y);
    L += BLUE * exp(-r / 520.) * .45 * e + ICE * exp(-r / 160.) * .8 * e;
    float an = atan(d.y, d.x) + uT * .12; L += (ICE * .6 + BLUE * .4) * pow(abs(sin(an * 9.)), 14.) * exp(-r / 950.) * uRays;
  }
  if (uShockA.x + uShockA.y > 0.) { // one ring across the snow
    vec2 d = (p - uShock.xy) / uS; float rr = length(d * vec2(1., 1. / .13));
    float k = exp(-pow((rr - uShock.z) / (18. + uShock.z * .025), 2.)) * uShockA.x + exp(-pow((rr - uShock.w) / (18. + uShock.w * .025), 2.)) * uShockA.y;
    L += (ICE * .95 + BLUE * .45) * k;
  }
  L += vec3(.93, .965, 1.) * uFlash;
  o = vec4(L, 0.);
}`;
  // strips: the line, edges, the bow. aX is -1..1 across; uMode 0 = light (additive), 1 = solid satin
  const VS_STRIP = `#version 300 es
in vec2 aP; in float aX; in vec4 aC; uniform vec2 uRes; out float vX; out vec4 vC;
void main(){ vX = aX; vC = aC; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_STRIP = `#version 300 es
precision highp float; in float vX; in vec4 vC; uniform float uMode; out vec4 o;
void main(){ float x = abs(vX);
  if (uMode < .5) { float f = exp(-x * x * 40.) + exp(-x * x * 4.) * .38; vec3 core = mix(vC.rgb, vec3(.95, .98, 1.), exp(-x * x * 160.)); o = vec4(core * f * vC.a, 0.); }
  else { float a = smoothstep(1., .72, x) * vC.a; float sh = .78 + .22 * (1. - x * x); o = vec4(vC.rgb * sh * a, a); } }`;
  const VS_TRI = `#version 300 es
in vec2 aP; in vec4 aC; uniform vec2 uRes; out vec4 vC;
void main(){ vC = aC; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_TRI = `#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){ o = vec4(vC.rgb * vC.a, vC.a); }`;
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
      P.fx = prog(VS_FULL, FS_FX); P.strip = prog(VS_STRIP, FS_STRIP); P.tri = prog(VS_TRI, FS_TRI); P.dot = prog(VS_DOT, FS_DOT); P.spark = prog(VS_SPARK, FS_SPARK);
      buf.fx = vao(P.fx, [['a', 2]], new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      buf.strip = vao(P.strip, [['aP', 2], ['aX', 1], ['aC', 4]]);
      buf.tri = vao(P.tri, [['aP', 2], ['aC', 4]]);
      buf.dot = vao(P.dot, [['aP', 2], ['aS', 1], ['aC', 4]]);
      buf.spark = vao(P.spark, [['aE', 2], ['aV', 2], ['aK', 4], ['aCol', 3]]);
      addEventListener('resize', () => { if (raf) size(); });
      return (ok = true);
    } catch (e) { console.warn('opening: no WebGL2, the cover shows its title', e); return (ok = false); }
  }
  // stage px -> screen px through the deck's fit; measured on play and resize only (no layout reads per frame)
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); gl.viewport(0, 0, cv.width, cv.height);
    const r = document.getElementById('deck').getBoundingClientRect(); st = { s: r.width / 1920, x: r.left, y: r.top };
    const h = document.querySelector('#sky .sk-hills'); // where the snow is, in stage px; offsets ignore the camera's transforms
    ground = h && h.offsetHeight ? (h.offsetTop + 0.14 * h.offsetHeight - st.y) / st.s : 862;
    sparks();
  }
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- camera and sky ----------
  let cam = { z: 1, fx: 0, fy: 0 };
  const scr = (x, y) => { const X = st.x + x * st.s, Y = st.y + y * st.s; return [cam.fx + (X - cam.fx) * cam.z, cam.fy + (Y - cam.fy) * cam.z]; };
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
    const dim = 0.45 * out3(seg(t, 0, 0.6)) * (1 - smooth(OPEN, OPEN + 0.9, t));
    sky.root.style.opacity = dim > 0.001 ? (1 - dim).toFixed(3) : '';
  }
  function resetSky() {
    if (!sky) return;
    for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) { el.style.transform = ''; el.style.transformOrigin = ''; el.style.opacity = ''; }
  }

  // ---------- the gift in 3D (stage px) ----------
  const BW = 330, BH = 272, LH = 58, F = 1600, ZC = 1600;
  const yawAt = t => -0.86 + 0.62 * io3(seg(t, 2.55, 6.6)), pitchAt = t => 0.3 - 0.06 * io3(seg(t, 3.65, 6.6));
  function proj(p, yaw, pitch, lift = [0, 0, 0]) {
    let [x, y, z] = p; x += lift[0]; y += lift[1]; z += lift[2];
    const cy = Math.cos(yaw), sy = Math.sin(yaw); [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    const cp = Math.cos(pitch), sp = Math.sin(pitch); [y, z] = [y * cp - z * sp, y * sp + z * cp];
    const zz = Math.max(160, z + ZC), s = F / zz; return [960 + x * s, ground + y * s, zz];
  }
  const rot = (n, yaw, pitch) => { let [x, y, z] = n; const cy = Math.cos(yaw), sy = Math.sin(yaw); [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    const cp = Math.cos(pitch), sp = Math.sin(pitch); [y, z] = [y * cp - z * sp, y * sp + z * cp]; return [x, y, z]; };
  function cuboid(x0, x1, y0, y1, z0, z1) {
    return { v: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
      f: [[[4, 5, 6, 7], [0, -1, 0]], [[0, 1, 5, 4], [0, 0, -1]], [[1, 2, 6, 5], [1, 0, 0]], [[2, 3, 7, 6], [0, 0, 1]], [[3, 0, 4, 7], [-1, 0, 0]]] };
  }
  const BODY = cuboid(-BW / 2, BW / 2, -BH, 0, -BW / 2, BW / 2), LID = cuboid(-BW / 2 - 10, BW / 2 + 10, -BH - LH, -BH + 6, -BW / 2 - 10, BW / 2 + 10);
  const lp = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  const cub = (a, b, c, d, v) => { const m = 1 - v; return [0, 1].map(k => m ** 3 * a[k] + 3 * m * m * v * b[k] + 3 * m * v * v * c[k] + v ** 3 * d[k]); };
  const geo = (t, lift = [0, 0, 0], lidLift = lift) => { const yaw = yawAt(t), pitch = pitchAt(t);
    return { yaw, pitch, B: BODY.v.map(p => proj(p, yaw, pitch, lift)), L: LID.v.map(p => proj(p, yaw, pitch, lidLift)) }; };
  // the wire: one stroke over all twelve edges
  const SEQ = [0, 1, 2, 3, 0, 4, 5, 6, 7, 4, 7, 3, 2, 6, 5, 1];
  // the ribbon the line lays down: two bands up the sides, two arms over the lid, in this order
  const BANDS = [ // [kind, t0, t1, ...]
    ['side', 3.85, 4.07, [3, 0, 4, 7], 'up'], ['arm', 4.07, 4.29, [4, 7], [5, 6]], ['arm', 4.37, 4.59, [7, 6], [4, 5]], ['side', 4.59, 4.8, [0, 1, 5, 4], 'down']];
  const mid = (V, a, b) => lp(V[a], V[b], 0.5);
  function bowLoops(top, sc) { // two teardrop loops leaning out from the knot, in stage px
    const loop = sx => { const K = [[0, 0], [sx * 40, -74], [sx * 122, -92], [sx * 130, -46], [sx * 138, -6], [sx * 62, 4], [0, 0]], pts = [];
      for (let k = 0; k <= 32; k++) { const v = k / 32, q = v < 0.5 ? cub(K[0], K[1], K[2], K[3], v * 2) : cub(K[3], K[4], K[5], K[6], v * 2 - 1); pts.push([top[0] + q[0] * sc, top[1] + q[1] * sc]); }
      return pts; };
    return [loop(1), loop(-1)];
  }
  const knot = g => { const top = proj([0, -BH - LH, 0], g.yaw, g.pitch); return { p: [top[0], top[1]], sc: F / top[2] }; };

  // ---------- the line: where the star's head is at time τ, in stage px ----------
  const ALONG = (pts, u) => { const n = pts.length - 1, f = clamp(u) * n, i = Math.min(n - 1, Math.floor(f)); return lp(pts[i], pts[i + 1], f - i); };
  function head(τ) {
    if (τ < 1.35 || τ > 10.05) return null;
    if (τ < 2.55) return cub(STAR, [1330, 190], [1390, ground - 40], geo(2.55).B[0], ioS(seg(τ, 1.35, 2.55))); // the fall: one long arc to the gift's first corner
    const g = geo(τ), B = g.B, L = g.L;
    if (τ < 3.65) { const f = seg(τ, 2.55, 3.65) * (SEQ.length - 1), i = Math.min(SEQ.length - 2, Math.floor(f)); return lp(B[SEQ[i]], B[SEQ[i + 1]], f - i); }
    if (τ < 3.85) return lp(B[1], mid(B, 3, 0), io3(seg(τ, 3.65, 3.85)));
    for (const [kind, a, b, A, Bb] of BANDS) if (τ < b) {
      if (τ < a) return ALONG([mid(L, 5, 6), L[6].slice(0, 2), mid(L, 6, 7)], seg(τ, 4.29, 4.37)); // the hop between the arms
      const p = seg(τ, a, b);
      if (kind === 'side') { const bot = mid(B, A[0], A[1]), top = mid(L, A[3], A[2]); return Bb === 'up' ? lp(bot, top, p) : lp(top, bot, p); }
      return lp(mid(L, A[0], A[1]), mid(L, Bb[0], Bb[1]), p);
    }
    const kn = knot(g);
    if (τ < 4.95) { const from = mid(B, 0, 1), v = io3(seg(τ, 4.8, 4.95)); return cub(from, [from[0], from[1] - 160], [kn.p[0], kn.p[1] - 120], kn.p, v); }
    if (τ < 5.45) { const [l1, l2] = bowLoops(kn.p, kn.sc), u = seg(τ, 4.95, 5.45); return u < 0.5 ? ALONG(l1, u * 2) : ALONG(l2, u * 2 - 1); }
    if (τ < OPEN) return kn.p;
    if (τ < 7.4) { const u = seg(τ, OPEN, 7.4), a = u * Math.PI * 5, r = 140 * (1 - u) + 16; // the light rises out of the gift in a slow spiral
      return [960 + Math.cos(a) * r, lerp(kn.p[1], 140, io3(u)) + Math.sin(a) * r * 0.22]; }
    if (τ < 7.7) return cub([960, 140], [720, 110], [470, 200], [500, 318], io3(seg(τ, 7.4, 7.7)));
    if (τ < 8.5) return [lerp(500, 1425, seg(τ, 7.7, 8.5)), 318];                    // writes CAREER (deck.css wipe, same pace)
    if (τ < 8.9) return cub([1425, 318], [1720, 380], [180, 420], [290, 505], io3(seg(τ, 8.5, 8.9)));
    if (τ < 9.7) return [lerp(290, 1630, seg(τ, 8.9, 9.7)), 505];                    // writes GROWTH, one letter at a time
    return cub([1630, 505], [1710, 470], [1730, 380], [1690, 392], io3(seg(τ, 9.7, 10.05))); // and rests on the hat
  }
  const lineGlow = t => t < 5.45 ? 1 : t < OPEN ? 0.55 + 0.45 * pulses(t) : t < 9.9 ? 1 : 1 - seg(t, 9.9, 10.1);
  function pulses(t) { // three heartbeats of light, then a held glow into the open
    let p = 0; for (const [a, d] of [[5.65, 0.5], [6.05, 0.4], [6.33, 0.28]]) if (t > a) p = Math.max(p, Math.exp(-(t - a) / d * 3) * seg(t, a, a + 0.06));
    return t < OPEN ? Math.max(p, seg(t, 6.45, 6.58)) : 0;
  }
  function sparks() { // shed along the line's whole flight; positions in stage px, mapped through the camera in the shader
    const R = rng(2026), N = 1800, out = new Float32Array(N * 11); let n = 0;
    for (let i = 0; i < N; i++) {
      const te = 1.4 + (10.05 - 1.4) * (i + R()) / N, h = head(te); if (!h) continue;
      const a = R() * Math.PI * 2, sp = 8 + R() * 40, c = R();
      out.set([h[0], h[1], Math.cos(a) * sp, Math.sin(a) * sp * 0.7 + 10, te, 0.7 + R() * 1.1, 3 + R() * 4.5, R() * 6.3,
        ...(c < 0.55 ? ICE : c < 0.82 ? LILAC : BLUE)], n * 11); n++;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.spark.b); gl.bufferData(gl.ARRAY_BUFFER, out.subarray(0, n * 11), gl.STATIC_DRAW); buf.sparkN = n;
  }

  // ---------- drawing helpers ----------
  function strip(out, pts, half, col, a) {
    if (pts.length < 2 || a <= 0) return;
    const nrm = i => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)]; const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    for (let i = 0; i < pts.length - 1; i++) {
      const n0 = nrm(i), n1 = nrm(i + 1), p0 = pts[i], p1 = pts[i + 1], w0 = half * (p0[2] ?? 1), w1 = half * (p1[2] ?? 1), a0 = a * (p0[3] ?? 1), a1 = a * (p1[3] ?? 1);
      const A0 = [p0[0] + n0[0] * w0, p0[1] + n0[1] * w0], B0 = [p0[0] - n0[0] * w0, p0[1] - n0[1] * w0], A1 = [p1[0] + n1[0] * w1, p1[1] + n1[1] * w1], B1 = [p1[0] - n1[0] * w1, p1[1] - n1[1] * w1];
      for (const [p, x, al] of [[A0, 1, a0], [B0, -1, a0], [A1, 1, a1], [A1, 1, a1], [B0, -1, a0], [B1, -1, a1]]) out.push(p[0], p[1], x, col[0], col[1], col[2], al);
    }
  }
  function draw(pr, b, data, n, mode, prim = gl.TRIANGLES) {
    if (!data.length) return;
    gl.useProgram(pr.p); gl.uniform2f(pr.u.uRes, W, H); if (pr.u.uMode) gl.uniform1f(pr.u.uMode, mode); if (pr.u.uDpr) gl.uniform1f(pr.u.uDpr, dpr);
    gl.bindVertexArray(b.v); gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(prim, 0, data.length / n);
  }
  const quad = (out, q, c) => out.push(...q[0], ...c, ...q[1], ...c, ...q[2], ...c, ...q[0], ...c, ...q[2], ...c, ...q[3], ...c);
  function faces(out, C, V, yaw, pitch, alpha, lidTone) {
    const S = V.map(p => scr(p[0], p[1]));
    const fs = C.f.map(([ids, n]) => ({ ids, n: rot(n, yaw, pitch), d: ids.reduce((s, i) => s + V[i][2], 0) / 4 })).filter(f => f.n[2] < 0.02).sort((a, b) => b.d - a.d);
    const y0 = Math.min(...C.v.map(v => v[1])), y1 = Math.max(...C.v.map(v => v[1]));
    for (const f of fs) { // pearl: lit faces near white, each face falling to a cool lilac-blue toward its foot
      const lit = clamp(0.62 + 0.38 * (-f.n[1] * 0.8 - f.n[0] * 0.35 - f.n[2] * 0.3)), k = 0.74 + 0.26 * lit, base = lidTone ? [0.985, 0.98, 1] : [0.96, 0.955, 0.985];
      const col = i => { const h = (C.v[i][1] - y0) / (y1 - y0 || 1), d = lidTone ? 0.04 * h : 0.2 * h * h; // h: 0 top, 1 foot
        return [(base[0] * k - 0.03 * (1 - lit)) * (1 - d) + 0.62 * d, (base[1] * k - 0.015 * (1 - lit)) * (1 - d) + 0.58 * d, base[2] * k * (1 - d) + 0.86 * d, alpha]; };
      const q = f.ids.map(i => S[i]), c = f.ids.map(col);
      out.push(...q[0], ...c[0], ...q[1], ...c[1], ...q[2], ...c[2], ...q[0], ...c[0], ...q[2], ...c[2], ...q[3], ...c[3]);
    }
  }
  const SIDEN = { '0,1,5,4': [0, 0, -1], '3,0,4,7': [-1, 0, 0], '1,2,6,5': [1, 0, 0], '2,3,7,6': [0, 0, 1] };
  function ribbon(out, t, g, alpha, bodyOnly) { // the satin the line has laid so far: side bands (body + lid) and the arms over the lid
    const satin = lit => [0.81 * (0.78 + 0.22 * lit), 0.37 * (0.78 + 0.22 * lit), 0.97 * (0.84 + 0.16 * lit), alpha];
    const B = g.B, L = g.L, S = v => scr(v[0], v[1]);
    const sides = [...BANDS.filter(b => b[0] === 'side').map(b => [b[3], b[4], seg(t, b[1], b[2])]), [[1, 2, 6, 5], 'up', seg(t, 4.59, 4.8)], [[2, 3, 7, 6], 'up', seg(t, 4.59, 4.8)]];
    for (const [ids, dir, p] of sides) {
      const n = rot(SIDEN[ids.join()], g.yaw, g.pitch); if (n[2] >= 0.02 || p <= 0) continue;
      const lit = clamp(0.62 + 0.38 * (-n[0] * 0.35 - n[2] * 0.3));
      const T = bodyOnly ? B : L, b0 = lp(B[ids[0]], B[ids[1]], 0.43), b1 = lp(B[ids[0]], B[ids[1]], 0.57), t0 = lp(T[ids[3]], T[ids[2]], 0.43), t1 = lp(T[ids[3]], T[ids[2]], 0.57);
      const q = dir === 'up' ? [b0, b1, lp(b1, t1, p), lp(b0, t0, p)] : [t0, t1, lp(t1, b1, p), lp(t0, b0, p)];
      quad(out, q.map(S), satin(lit));
    }
    if (!bodyOnly) for (const [kind, a, b, E1, E2] of BANDS) if (kind === 'arm') {
      const p = seg(t, a, b); if (p <= 0) continue;
      const a0 = lp(L[E1[0]], L[E1[1]], 0.43), a1 = lp(L[E1[0]], L[E1[1]], 0.57), c0 = lp(L[E2[0]], L[E2[1]], 0.43), c1 = lp(L[E2[0]], L[E2[1]], 0.57);
      quad(out, [a0, a1, lp(a1, c1, p), lp(a0, c0, p)].map(S), satin(1));
    }
  }

  // ---------- one frame ----------
  function frame(t, still) {
    const push = io3(seg(t, 2.6, OPEN - 0.1)) * (1 - io3(seg(t, OPEN + 0.1, OPEN + 1.2))); // a slow push-in while the gift is made
    cam = { z: 1 + 0.2 * push, fx: st.x + 960 * st.s, fy: st.y + (ground - BH * 0.5) * st.s };
    if (!still) moveSky(t);

    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);

    // ---- full-screen light
    const f = P.fx, u = f.u; gl.useProgram(f.p);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uT, t); gl.uniform1f(u.uS, st.s);
    const kindle = out3(seg(t, 0.35, 1.1)) * (1 - seg(t, 1.35, 1.6)), swell = 0.12 + 0.28 * io3(seg(t, 0.7, 1.35));
    gl.uniform4f(u.uSpark, st.x + STAR[0] * st.s, st.y + STAR[1] * st.s, kindle, swell);
    const leak = pulses(t), [bx0, by0] = scr(960, ground - BH - 4);
    gl.uniform4f(u.uBeam, bx0, by0, leak, 0);
    const open = t >= OPEN, e = seg(t, OPEN, OPEN + 0.12), end = 1 - smooth(OPEN + 0.25, OPEN + 1.5, t), [ox, oy] = scr(960, ground - BH * 0.6);
    gl.uniform4f(u.uOpen, ox, oy, open ? e : 0, end); gl.uniform1f(u.uPw, lerp(200, 46, smooth(OPEN + 0.15, OPEN + 1.4, t)));
    gl.uniform1f(u.uRays, open ? e * Math.exp(-(t - OPEN) * 0.9) * 0.3 * (1 - smooth(OPEN + 0.8, OPEN + 1.6, t)) : 0);
    const [gx, gy] = scr(960, ground), r1 = out3(seg(t, OPEN, OPEN + 1.4)), r2 = out3(seg(t, OPEN + 0.14, OPEN + 1.6));
    gl.uniform4f(u.uShock, gx, gy, 60 + 2900 * r1, 60 + 2900 * r2);
    gl.uniform2f(u.uShockA, open && r1 < 1 ? 0.8 * (1 - r1) : 0, open && r2 < 1 ? 0.4 * (1 - r2) : 0);
    gl.uniform1f(u.uFlash, !open ? 0 : t < OPEN + 0.04 ? seg(t, OPEN, OPEN + 0.04) * 0.45 : 0.45 * Math.exp(-(t - OPEN - 0.04) * 6.5));
    gl.bindVertexArray(buf.fx.v); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ---- the gift: drawn in light, filled, wrapped by the line, opened
    const glow = [], tris = [], solid = [];
    const lt = open ? seg(t, OPEN, OPEN + 0.75) : 0, lidLift = open ? [-60 * lt, -900 * out3(lt), -520 * out3(lt)] : [0, -26 * leak, 0];
    const g = geo(t, [0, open ? 50 * out3(seg(t, OPEN, OPEN + 0.6)) : 0, 0], lidLift);
    const fill = out3(seg(t, 3.45, 3.95)), bodyA = 1 - seg(t, OPEN + 0.1, OPEN + 0.6), lidA = 1 - seg(t, OPEN + 0.18, OPEN + 0.5);
    if (t > 2.55 && bodyA > 0) { // the wire the line has drawn, settling to a faint rim of light as the faces fill
      const f2 = seg(t, 2.55, 3.65) * (SEQ.length - 1), S = g.B.map(v => scr(v[0], v[1]));
      const vis = BODY.f.slice(1).filter(([, n]) => rot(n, g.yaw, g.pitch)[2] < 0.02).map(f => f[0]), seen = (a, b) => vis.some(ids => ids.includes(a) && ids.includes(b));
      for (let i = 0; i < SEQ.length - 1 && i < f2; i++) strip(glow, [S[SEQ[i]], lp(S[SEQ[i]], S[SEQ[i + 1]], Math.min(1, f2 - i))], 12 * st.s, CYAN, (1 - (seen(SEQ[i], SEQ[i + 1]) ? 0.8 : 1) * fill) * bodyA);
    }
    if (fill > 0 && bodyA > 0) faces(tris, BODY, g.B, g.yaw, g.pitch, fill * bodyA, false);
    if (fill > 0 && lidA > 0) faces(tris, LID, open ? LID.v.map(p => proj(p, g.yaw + 0.5 * lt, g.pitch - 0.6 * lt, lidLift)) : g.L, open ? g.yaw + 0.5 * lt : g.yaw, open ? g.pitch - 0.6 * lt : g.pitch, fill * lidA, true);
    if (fill > 0 && !open) ribbon(tris, t, g, fill);
    else if (open && bodyA > 0) ribbon(tris, 20, g, bodyA, true);
    const bow = seg(t, 4.95, 5.45);
    if (bow > 0 && lidA > 0) {
      const kn = open ? (() => { const tp = proj([0, -BH - LH, 0], g.yaw + 0.5 * lt, g.pitch - 0.6 * lt, lidLift); return { p: [tp[0], tp[1]], sc: F / tp[2] }; })() : knot(g);
      const [l1, l2] = bowLoops(kn.p, kn.sc), w = 11 * kn.sc * st.s * cam.z, a = lidA * (1 - seg(t, OPEN, OPEN + 0.2));
      strip(solid, l1.slice(0, Math.max(2, Math.round(33 * clamp(bow * 2)))).map(v => scr(v[0], v[1])), w, BOW, a);
      if (bow > 0.5) strip(solid, l2.slice(0, Math.max(2, Math.round(33 * clamp(bow * 2 - 1)))).map(v => scr(v[0], v[1])), w, BOW, a);
    }
    if (leak > 0.02 && !open) { const S = g.B.map(v => scr(v[0], v[1])); strip(glow, [4, 5, 6, 7, 4].map(i => S[i]), 30 * st.s, CYAN, leak); }

    // ---- the line itself: a tapering comet of light; longer and brighter while it writes
    const lg = lineGlow(t), trail = [], writing = seg(t, 7.2, 7.7) * (1 - seg(t, 9.8, 10.1)), tl = 0.55 + 0.25 * writing;
    if (t > 1.35 && t < 10.1) for (let k = 48; k >= 0; k--) { const τ = t - tl * k / 48, h = τ > 1.35 ? head(τ) : null; if (h) trail.push([...scr(h[0], h[1]), 0.15 + 0.85 * (1 - k / 48)]); }
    if (trail.length > 1) { strip(glow, trail, (40 + 22 * writing) * st.s, LILAC, lg); strip(glow, trail.slice(-18), (22 + 10 * writing) * st.s, CYAN, lg * 0.9); }
    for (const [a, b] of [[7.7, 8.5], [8.9, 9.7]]) if (t > a && t < b + 1.4) { // light painting: the written words glow on for a moment
      const pts = []; for (let k = 0; k <= 60; k++) { const τ = lerp(a, Math.min(t, b), k / 60), h = head(τ); pts.push([...scr(h[0], h[1]), 1, Math.exp(-(t - τ) / 0.7)]); }
      strip(glow, pts, 22 * st.s, BLUE, 0.55 * (1 - seg(t, b + 0.6, b + 1.4)));
    }
    const dots = [], hh = t > 1.35 && t < 10.1 ? head(t) : null;
    if (hh) { const [hx, hy] = scr(hh[0], hh[1]); dots.push(hx, hy, (200 + 90 * writing) * st.s, ...BLUE, 0.8 * lg, hx, hy, (58 + 30 * writing) * st.s, ...ICE, lg);
      if (writing > 0) strip(glow, [[hx - 170 * st.s, hy], [hx, hy], [hx + 170 * st.s, hy]], 6 * st.s, ICE, 0.7 * writing * lg); } // the tip flares

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); draw(P.tri, buf.tri, tris, 6); draw(P.strip, buf.strip, solid, 7, 1);
    gl.blendFunc(gl.ONE, gl.ONE); draw(P.strip, buf.strip, glow, 7, 0); draw(P.dot, buf.dot, dots, 7, 0, gl.POINTS);
    if (t > 1.35 && buf.sparkN) {
      const sp2 = P.spark; gl.useProgram(sp2.p); gl.uniform2f(sp2.u.uRes, W, H); gl.uniform2f(sp2.u.uO, st.x, st.y);
      gl.uniform4f(sp2.u.uCam, cam.fx, cam.fy, cam.z, 0); gl.uniform1f(sp2.u.uT, t); gl.uniform1f(sp2.u.uS, st.s); gl.uniform1f(sp2.u.uDpr, dpr);
      gl.bindVertexArray(buf.spark.v); gl.drawArrays(gl.POINTS, 0, buf.sparkN);
    }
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
      '--t-wipe': 7.7, '--t-g': 8.976, '--t-hat': 9.95, '--t-ice': 10.15, '--t-tag': 10.4, '--t-meta': 10.75, '--t-alf': 11.3 })) sec.style.setProperty(k, v + 's');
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
  const warm = () => { if (raf || !init()) return; size(); frame(OPEN + 0.3, true); frame(8.6, true); gl.finish(); gl.clear(gl.COLOR_BUFFER_BIT);
    sky = skyEls(); for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) el.style.willChange = 'transform'; // the crane's layers, kept on the GPU
    document.querySelectorAll('section.cover img').forEach(i => i.decode?.().catch(() => {})); }; // and the cover's pictures, decoded before they're needed
  if (document.readyState === 'complete') (window.requestIdleCallback || setTimeout)(warm); else addEventListener('load', () => (window.requestIdleCallback || setTimeout)(warm));
  return { play, stop, get busy() { return !!raf; }, DUR,
    frame: t => { if (init()) { sky = sky || skyEls(); size(); cv.style.display = 'block'; frame(t); } } }; // frame(t): a still, for checks and renders
})();
