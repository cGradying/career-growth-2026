// The cover's 20-second opening, live: one WebGL2 layer over the real deck, driven by one clock.
// It draws only light (grid, spark, warp, ribbon, the gift, beams, pillar, shockwave, particles); the camera
// moves the deck's own sky (#sky planes), and the deck's own title, logos and Alf arrive by CSS (deck.css,
// .cover.op) on the same clock. Every frame is a pure function of t, so a covered window lands on time.
// Sizes: everything is laid out in stage px (1920×1080) and mapped through the deck's live fit, so it fills
// any window. Particles land on build/opening-points.js: the title's own pixels, sampled from the cover.
window.Opening = (() => {
  const DUR = 20;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const io3 = p => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, out3 = p => 1 - (1 - p) ** 3, in3 = p => p * p * p;
  const out5 = p => 1 - (1 - p) ** 5, ioS = p => -(Math.cos(Math.PI * p) - 1) / 2;
  const ICE = [0.92, 0.965, 1], BLUE = [0.26, 0.69, 1], CYAN = [0.22, 0.9, 1], LILAC = [0.78, 0.49, 1], BOW = [0.81, 0.37, 0.97];

  let cv, gl, P = {}, buf = {}, ok = null, raf = 0, t0 = 0, sec = null, W = 0, H = 0, dpr = 1;
  let st = { s: 1, x: 0, y: 0 }, ground = 862, sky = null, seal = [0, 0];

  // ---------- GL ----------
  const VS_FULL = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const FS_FX = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 uRes, uO; uniform float uDpr, uT, uS, uVeil, uGrid, uWash, uRays, uFlash, uPw;
uniform vec4 uLock, uSpark, uBeam, uOpen, uShock; uniform vec3 uWarp; uniform vec2 uShockA, uWarpC;
const vec3 ICE = vec3(.92,.965,1.), BLUE = vec3(.26,.69,1.), CYAN = vec3(.22,.9,1.), LILAC = vec3(.78,.49,1.);
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int k = 0; k < 4; k++){ s += a * vn(p); p *= 2.03; a *= .5; } return s; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 C = vec3(0.); float A = 0.; vec3 L = vec3(0.);
  // the lockup: the night dims and a fine grid draws out from the centre, a cross on every node
  if (uVeil > 0.) {
    vec2 q = (p - uO) / uS; float r = length(q - vec2(960., 520.));
    float rev = smoothstep(uGrid * 1500., uGrid * 1500. - 260., r);
    vec2 g = abs(fract(q / 120. + .5) - .5) * 120.;
    float line = (1. - smoothstep(0., 1.1 / uS, min(g.x, g.y))) * .07;
    float node = (1. - smoothstep(0., 1.4 / uS, min(g.x, g.y))) * step(max(g.x, g.y), 8.) * .6;
    C = vec3(.025, .008, .07) * uVeil; A = uVeil;
    L += ICE * (line + node) * rev * uVeil * (1. - smoothstep(700., 1500., r));
  }
  if (uLock.w > 0.) { float d = abs(length(p - uLock.xy) - uLock.z) / uS; L += (ICE * exp(-d * d / 4.) + BLUE * .45 * exp(-d * d / 260.)) * uLock.w; }
  // the warp: streaks of light tunnelling past, a blue core, nebulae in the aurora's colours
  if (uWarp.x > 0.) {
    vec2 d = (p - uWarpC) / uS; float r = length(d), an = atan(d.y, d.x);
    vec3 col = mix(vec3(.16, .34, .86), vec3(.02, .008, .1), smoothstep(0., 1150., r));
    col += vec3(.12, .05, .4) * smoothstep(60., 420., r) * (1. - smoothstep(420., 1150., r)) * .7;
    float n = fbm(vec2(an * 1.6, log(r + 1.) * 2.2 - uWarp.y * 1.4));
    col += (LILAC * .3 * n + CYAN * .12 * (1. - n)) * smoothstep(1400., 160., r);
    float N = 560., u = (an + 3.14159) / 6.28318 * N, bin = floor(u), fa = fract(u);
    float z = fract(h11(bin) - uWarp.y * .32);
    float head = 70. / max(z, .03), tail = 70. / min(1.2, z + min(.5, uWarp.z * .03));
    float along = smoothstep(tail, tail + (head - tail) * .3, r) * (1. - smoothstep(head - 2., head, r));
    float w = 1. - smoothstep(.08, .36, abs(fa - .5));
    float br = clamp((1. - z) * 1.3, 0., 1.) * clamp(uWarp.z * .6 + .25, 0., 1.);
    vec3 sc = h11(bin + 3.) < .55 ? ICE : mix(BLUE, LILAC, step(.5, h11(bin + 7.)));
    col += sc * along * w * br * 1.7;
    col += ICE * .45 * exp(-r * r / 60000.);
    col = mix(col, vec3(.84, .925, 1.), uWash);
    C = mix(C, col, uWarp.x); A = mix(A, 1., uWarp.x);
  }
  // the spark in the aurora: a hot core, a halo, an anamorphic streak, a four-point star
  if (uSpark.z > 0.) {
    vec2 d = (p - uSpark.xy) / uS; float r = length(d), on = uSpark.z, f = uSpark.w;
    L += ICE * exp(-r * r / pow(5. + 46. * f, 2.)) * on * 1.3 + BLUE * exp(-r / (26. + 220. * f)) * .8 * on;
    L += BLUE * exp(-abs(d.y) / (2.5 + 10. * f)) * exp(-abs(d.x) / (240. + 1300. * f)) * on;
    L += CYAN * .4 * exp(-abs(d.y) / (6. + 18. * f)) * exp(-abs(d.x) / (90. + 340. * f)) * on;
    float an = atan(d.y, d.x) + uT * .6; L += ICE * pow(abs(cos(an * 2.)), 90.) * exp(-r / (50. + 400. * f)) * on * .9;
  }
  // light breaking out under the lid: beams fanning up into the night, a halo
  if (uBeam.z > 0.) {
    vec2 d = (p - uBeam.xy) / uS; float r = length(d), an = atan(-d.y, d.x);
    float up = smoothstep(10., -30., d.y), rays = pow(abs(sin(an * 11. + 1.3)), 16.);
    L += (ICE * .55 + BLUE * .7) * rays * up * exp(-r / (560. * uBeam.z + 1.)) * uBeam.z * smoothstep(0., 60., r);
    L += BLUE * exp(-length(d * vec2(1., 3.2)) / (320. * uBeam.z + 1.)) * uBeam.z * .55;
  }
  // the open: a pillar of light to the sky, god rays, a glow
  if (uOpen.z > 0.) {
    vec2 d = (p - uOpen.xy) / uS; float e = uOpen.z * uOpen.w, x = abs(d.x) / uPw, r = length(d);
    L += (ICE * exp(-x * x * 7.) * 1.25 + BLUE * exp(-x * x * 1.1) * .45) * e * smoothstep(30., -80., d.y);
    L += BLUE * exp(-r / 520.) * .5 * e + ICE * exp(-r / 160.) * .85 * e;
    float an = atan(d.y, d.x) + uT * .12; L += (ICE * .6 + BLUE * .4) * pow(abs(sin(an * 9.)), 14.) * exp(-r / 950.) * uRays;
  }
  // the shockwave across the snow: two rings on the ground plane
  if (uShockA.x + uShockA.y > 0.) {
    vec2 d = (p - uShock.xy) / uS; float rr = length(d * vec2(1., 1. / .13));
    float k = exp(-pow((rr - uShock.z) / (18. + uShock.z * .025), 2.)) * uShockA.x + exp(-pow((rr - uShock.w) / (18. + uShock.w * .025), 2.)) * uShockA.y;
    L += (ICE * .95 + BLUE * .45) * k;
  }
  L += vec3(.93, .965, 1.) * uFlash;
  o = vec4(C + L, A);
}`;
  // strips: ribbon, edges, bow, seam. aX is -1..1 across; uMode 0 = light (additive), 1 = solid ribbon
  const VS_STRIP = `#version 300 es
in vec2 aP; in float aX; in vec4 aC; uniform vec2 uRes; out float vX; out vec4 vC;
void main(){ vX = aX; vC = aC; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_STRIP = `#version 300 es
precision highp float; in float vX; in vec4 vC; uniform float uMode; out vec4 o;
void main(){ float x = abs(vX);
  if (uMode < .5) { float f = exp(-x * x * 40.) + exp(-x * x * 4.) * .38; vec3 core = mix(vC.rgb, vec3(.95, .98, 1.), exp(-x * x * 160.)); o = vec4(core * f * vC.a, 0.); }
  else { float a = smoothstep(1., .72, x) * vC.a; float sh = .78 + .22 * (1. - x * x); o = vec4(vC.rgb * sh * a, a); } }`;
  // the gift's faces: flat-lit triangles, premultiplied
  const VS_TRI = `#version 300 es
in vec2 aP; in vec4 aC; uniform vec2 uRes; out vec4 vC;
void main(){ vC = aC; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_TRI = `#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){ o = vec4(vC.rgb * vC.a, vC.a); }`;
  // soft points: the snow pulled in, the ribbon's head
  const VS_DOT = `#version 300 es
in vec2 aP; in float aS; in vec4 aC; uniform vec2 uRes; uniform float uDpr; out vec4 vC;
void main(){ vC = aC; gl_PointSize = aS * uDpr; gl_Position = vec4(aP.x / uRes.x * 2. - 1., 1. - aP.y / uRes.y * 2., 0., 1.); }`;
  const FS_DOT = `#version 300 es
precision highp float; in vec4 vC; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = exp(-d * d * 4.5) * (1. - smoothstep(.85, 1., d)); o = vec4(vC.rgb * vC.a * f, 0.); }`;
  // the burst: every particle's path is closed-form in t (fly out, swirl, land on its own title pixel)
  const VS_PART = `#version 300 es
in vec2 aTgt; in vec3 aCol; in vec2 aV; in vec4 aK;   // aK: t0, home, swirl, size
uniform vec2 uRes, uO, uOrig; uniform float uT, uS, uDpr; out vec3 vC; out float vA;
float io3(float p){ return p < .5 ? 4. * p * p * p : 1. - pow(-2. * p + 2., 3.) / 2.; }
void main(){
  float dt = max(uT - aK.x, 0.), kd = 2.1;
  vec2 b = uOrig + aV * uS * (1. - exp(-kd * dt)) / kd + vec2(0., 55. * uS * dt * dt);
  float h = io3(clamp((uT - aK.y) / 1.45, 0., 1.));
  float ang = (1. - h) * 2.6 * aK.z + uT * 2.6, rad = (1. - h) * (1. - h) * 110. * uS;
  vec2 pos = mix(b, uO + aTgt * uS, h) + vec2(cos(ang), sin(ang) * .6) * rad;
  vA = (uT < aK.x ? 0. : clamp(dt * 9., 0., 1.)) * (1. - clamp((uT - aK.y - 1.15) / .75, 0., 1.)) * (.65 + .35 * sin(uT * 13. + aK.z * 9.));
  vC = mix(vec3(.93, .97, 1.), aCol, .25 + .75 * h);
  gl_PointSize = max(1., aK.w * uS * (1. + (1. - h) * .9) * uDpr);
  gl_Position = vec4(pos.x / uRes.x * 2. - 1., 1. - pos.y / uRes.y * 2., 0., 1.);
}`;
  const FS_PART = `#version 300 es
precision highp float; in vec3 vC; in float vA; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = exp(-d * d * 3.2) * (1. - smoothstep(.8, 1., d)); o = vec4(vC * vA * f, 0.); }`;

  function prog(vs, fs) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let k = 0; k < n; k++) { const name = gl.getActiveUniform(p, k).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u, a: name => gl.getAttribLocation(p, name) };
  }
  // one vertex array per program; layout: [name, size] in an interleaved float buffer
  function vao(pr, layout, data, usage = gl.DYNAMIC_DRAW) {
    const v = gl.createVertexArray(), b = gl.createBuffer(), stride = layout.reduce((s, l) => s + l[1], 0) * 4;
    gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data || 4, usage);
    let off = 0; for (const [name, size] of layout) { const loc = pr.a(name); if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); } off += size * 4; }
    gl.bindVertexArray(null); return { v, b, n: stride / 4 };
  }
  function init() {
    if (ok !== null) return ok;
    try {
      cv = document.createElement('canvas'); cv.id = 'opening'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
      gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: true, alpha: true });
      if (!gl) return (ok = false);
      P.fx = prog(VS_FULL, FS_FX); P.strip = prog(VS_STRIP, FS_STRIP); P.tri = prog(VS_TRI, FS_TRI); P.dot = prog(VS_DOT, FS_DOT); P.part = prog(VS_PART, FS_PART);
      buf.fx = vao(P.fx, [['a', 2]], new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      buf.strip = vao(P.strip, [['aP', 2], ['aX', 1], ['aC', 4]]);
      buf.tri = vao(P.tri, [['aP', 2], ['aC', 4]]);
      buf.dot = vao(P.dot, [['aP', 2], ['aS', 1], ['aC', 4]]);
      buf.part = vao(P.part, [['aTgt', 2], ['aCol', 3], ['aV', 2], ['aK', 4]], parts(), gl.STATIC_DRAW);
      addEventListener('resize', size);
      return (ok = true);
    } catch (e) { console.warn('opening: no WebGL2, the cover shows its title', e); return (ok = false); }
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); gl.viewport(0, 0, cv.width, cv.height);
    measure(); measureGround();
  }
  // seeded, so the burst is the same every time
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function parts() {
    const pts = window.OPENING_PTS || [], R = rng(2026), n = pts.length / 5, out = new Float32Array(n * 11);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (R() - 0.5) * 2.6, sp = 380 + R() * 1500, o = i * 11;
      out.set([pts[i * 5], pts[i * 5 + 1], pts[i * 5 + 2] / 255, pts[i * 5 + 3] / 255, pts[i * 5 + 4] / 255, Math.cos(a) * sp, Math.sin(a) * sp,
        13.02 + R() * 0.07, 14.1 + R() * 1.05, (R() - 0.5) * 2, 3 + R() * 5.5], o);
    }
    buf.partN = n; return out;
  }
  const SUCK = (() => { const R = rng(7); return Array.from({ length: 360 }, () => ({ a: R() * Math.PI * 2, r: 320 + R() * 1000, t0: 10.3 + R() * 2.4, s: 3 + R() * 5 })); })();

  // ---------- stage, camera, sky ----------
  // stage px -> screen px through the deck's fit, then the camera: a zoom about the gift, a shake
  let cam = { z: 1, fx: 0, fy: 0, sx: 0, sy: 0 };
  const scr = (x, y) => { const X = st.x + x * st.s, Y = st.y + y * st.s; return [cam.fx + (X - cam.fx) * cam.z + cam.sx, cam.fy + (Y - cam.fy) * cam.z + cam.sy]; };
  function measure() {
    const r = document.getElementById('deck').getBoundingClientRect(); st = { s: r.width / 1920, x: r.left, y: r.top };
  }
  function measureGround() { // where the snow is, in stage px (calibrated at 16:9); layout offsets ignore the camera's transforms
    const h = document.querySelector('#sky .sk-hills');
    ground = h && h.offsetHeight ? (h.offsetTop + 0.14 * h.offsetHeight - st.y) / st.s : 862;
  }
  function skyEls() {
    const q = s => document.querySelector(s);
    return { root: q('#sky'), base: q('#sky .sk-base'), stars: [...document.querySelectorAll('#sky .sk-stars')], aur: q('#sky .sk-aurora'),
      far: q('#sky .d-far'), mid: q('#sky .d-mid'), near: q('#sky .d-near'), front: q('#sky .d-front') };
  }
  function moveSky(t) {
    if (!sky) return;
    const k = t < 3.45 ? 0 : 1 - out3(seg(t, 5.7, 8.7)), u = st.s; // the sky only leaves rest while the warp hides it
    const set = (el, y) => { if (el) el.style.transform = y ? `translate3d(0, ${y.toFixed(1)}px, 0)` : ''; };
    set(sky.base, 140 * k * u); sky.stars.forEach(e => set(e, 40 * k * u)); set(sky.aur, 120 * k * u);
    set(sky.far, 430 * k * u); set(sky.mid, 660 * k * u); set(sky.near, 840 * k * u); set(sky.front, 950 * k * u);
    // arrive tilted and rolled (a crane coming level), then push in on the gift, then ease home
    const tilt = 15 * k, roll = -5 * k * (1 - 0.4 * k), zoomIn = 1 + 0.3 * k;
    sky.root.style.transformOrigin = `${cam.fx.toFixed(1)}px ${cam.fy.toFixed(1)}px`;
    sky.root.style.transform = (k > 0.001 || cam.z !== 1 || cam.sx || cam.sy)
      ? `translate3d(${cam.sx.toFixed(1)}px, ${cam.sy.toFixed(1)}px, 0) perspective(1600px) rotateX(${tilt.toFixed(2)}deg) rotateZ(${roll.toFixed(2)}deg) scale(${(zoomIn * cam.z).toFixed(4)})` : '';
    // the sky leans in before the open, and flares back after
    if (sky.aur) sky.aur.style.transition = 'none'; // its CSS fade would smear the per-frame dim
    if (sky.aur) sky.aur.style.opacity = (t > 10.2 && t < 13.4) ? (1 - 0.4 * seg(t, 10.2, 12.6) * (1 - seg(t, 13.0, 13.4))).toFixed(3) : '';
  }
  function resetSky() {
    if (!sky) return;
    for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) { el.style.transform = ''; el.style.transformOrigin = ''; el.style.opacity = ''; el.style.transition = ''; }
  }

  // ---------- the gift in 3D (stage px), projected, then drawn as flat-lit triangles ----------
  const BW = 330, BH = 272, LH = 58, F = 1600, ZC = 1600;
  function proj(p, yaw, pitch, lift) {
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
  const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [5, 6], [6, 7], [7, 4]];
  const lp = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  function cuboidTris(out, C, yaw, pitch, lift, alpha, lidTone) {
    const V = C.v.map(p => proj(p, yaw, pitch, lift)), S = V.map(p => scr(p[0], p[1]));
    const faces = C.f.map(([ids, n]) => ({ ids, n: rot(n, yaw, pitch), d: ids.reduce((s, i) => s + V[i][2], 0) / 4 })).filter(f => f.n[2] < 0.02).sort((a, b) => b.d - a.d);
    const quad = (q, c) => { out.push(...q[0], ...c, ...q[1], ...c, ...q[2], ...c, ...q[0], ...c, ...q[2], ...c, ...q[3], ...c); };
    for (const f of faces) {
      const q = f.ids.map(i => S[i]), lit = clamp(0.62 + 0.38 * (-f.n[1] * 0.8 - f.n[0] * 0.35 - f.n[2] * 0.3)), k = 0.72 + 0.28 * lit;
      const base = lidTone ? [0.985, 0.98, 1] : [0.955, 0.95, 0.975];
      quad(q, [base[0] * k - 0.03 * (1 - lit), base[1] * k - 0.015 * (1 - lit), base[2] * k, alpha]);
      const strips = f.n[1] < -0.5 ? [[0, 1, 2, 3], [1, 2, 3, 0]] : [[0, 1, 2, 3]];
      for (const [a, b, c, d] of strips) quad([lp(q[a], q[b], 0.43), lp(q[a], q[b], 0.57), lp(q[d], q[c], 0.57), lp(q[d], q[c], 0.43)], [0.81 * (0.78 + 0.22 * lit), 0.37 * (0.78 + 0.22 * lit), 0.97 * (0.84 + 0.16 * lit), alpha]);
    }
    return S;
  }

  // ---------- strips ----------
  // a polyline in screen px becomes a triangle strip (as triangles) with a soft profile across
  function strip(out, pts, half, col, a) {
    if (pts.length < 2 || a <= 0) return;
    const nrm = i => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)]; const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    for (let i = 0; i < pts.length - 1; i++) {
      const n0 = nrm(i), n1 = nrm(i + 1), p0 = pts[i], p1 = pts[i + 1], w0 = half * (pts[i][2] ?? 1), w1 = half * (pts[i + 1][2] ?? 1);
      const A0 = [p0[0] + n0[0] * w0, p0[1] + n0[1] * w0], B0 = [p0[0] - n0[0] * w0, p0[1] - n0[1] * w0], A1 = [p1[0] + n1[0] * w1, p1[1] + n1[1] * w1], B1 = [p1[0] - n1[0] * w1, p1[1] - n1[1] * w1];
      for (const [p, x] of [[A0, 1], [B0, -1], [A1, 1], [A1, 1], [B0, -1], [B1, -1]]) out.push(p[0], p[1], x, col[0], col[1], col[2], a);
    }
  }
  function drawStrips(data, mode) {
    if (!data.length) return;
    gl.useProgram(P.strip.p); gl.uniform2f(P.strip.u.uRes, W, H); gl.uniform1f(P.strip.u.uMode, mode);
    gl.bindVertexArray(buf.strip.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.strip.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 7);
  }
  function drawTris(data) {
    if (!data.length) return;
    gl.useProgram(P.tri.p); gl.uniform2f(P.tri.u.uRes, W, H);
    gl.bindVertexArray(buf.tri.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.tri.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 6);
  }
  function drawDots(data) {
    if (!data.length) return;
    gl.useProgram(P.dot.p); gl.uniform2f(P.dot.u.uRes, W, H); gl.uniform1f(P.dot.u.uDpr, dpr);
    gl.bindVertexArray(buf.dot.v); gl.bindBuffer(gl.ARRAY_BUFFER, buf.dot.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, data.length / 7);
  }

  // the ribbon of light: two cubic segments sweeping the valley, diving to where the gift will stand
  const RIB = [[-260, 420], [420, 120], [1500, 90], [1600, 460], [1700, 840], [620, 1010], [960, 0]];
  function rib(u) {
    const s = u < 0.5 ? 0 : 3, v = u < 0.5 ? u * 2 : (u - 0.5) * 2, m = 1 - v, P4 = [RIB[s], RIB[s + 1], RIB[s + 2], RIB[s + 3]];
    if (s === 3) P4[3] = [960, ground - BH * 0.55];
    return [0, 1].map(k => m ** 3 * P4[0][k] + 3 * m * m * v * P4[1][k] + 3 * m * v * v * P4[2][k] + v ** 3 * P4[3][k]);
  }
  // the bow: two loops in the top's plane, drawn as a lilac ribbon
  const cub = (a, b, c, d, v) => { const m = 1 - v; return [0, 1].map(k => m ** 3 * a[k] + 3 * m * m * v * b[k] + 3 * m * v * v * c[k] + v ** 3 * d[k]); };
  function bowPts(top, sc, draw) {
    const loop = sx => { const pts = [], K = [[0, 0], [sx * 40, -74], [sx * 122, -92], [sx * 130, -46], [sx * 138, -6], [sx * 62, 4], [0, 0]];
      for (let k = 0; k <= 32; k++) { const v = k / 32, q = v < 0.5 ? cub(K[0], K[1], K[2], K[3], v * 2) : cub(K[3], K[4], K[5], K[6], v * 2 - 1); pts.push([top[0] + q[0] * sc, top[1] + q[1] * sc]); }
      return pts.slice(0, Math.max(2, Math.round(33 * draw))); };
    return [loop(1), loop(-1)];
  }
  function pulses(t) { // four heartbeats of light, faster each time, then a held glow into the open
    let p = 0; for (const [a, d] of [[10.45, 0.55], [11.15, 0.45], [11.75, 0.36], [12.25, 0.28], [12.6, 0.24]]) if (t > a) p = Math.max(p, Math.exp(-(t - a) / d * 3) * seg(t, a, a + 0.06));
    return t < 13 ? Math.max(p, seg(t, 12.7, 12.98)) : 0;
  }

  // ---------- one frame ----------
  function frame(t) {
    measure();
    // camera: the push in on the gift, the shake of the open
    const push = io3(seg(t, 9.4, 12.95)) * (1 - io3(seg(t, 13.6, 16.8)));
    const [bx, by] = [st.x + 960 * st.s, st.y + (ground - BH * 0.5) * st.s];
    cam = { z: 1 + 0.26 * push, fx: bx, fy: by, sx: 0, sy: 0 };
    if (t > 13) { const e = Math.exp(-(t - 13) * 5.2) * 18 * st.s; cam.sx = e * Math.sin(t * 83); cam.sy = e * Math.cos(t * 67); }
    if (t > 10.6 && t < 12.96) { const j = seg(t, 10.6, 12.96) ** 2 * 4 * st.s; cam.sx += j * Math.sin(t * 91); cam.sy += j * Math.cos(t * 77); }
    moveSky(t);

    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // ---- full-screen light and the warp
    const f = P.fx, u = f.u; gl.useProgram(f.p);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uT, t); gl.uniform1f(u.uS, st.s); gl.uniform2f(u.uO, st.x, st.y);
    const veil = 0.78 * out3(seg(t, 0, 0.6)) * (1 - seg(t, 3.3, 3.6));
    gl.uniform1f(u.uVeil, veil); gl.uniform1f(u.uGrid, out3(seg(t, 0.15, 1.7)));
    const im = t < 2.7 && document.querySelector('section.on.cover .brand img'); // the seal, live: the ring draws round it and follows it up
    if (im) { const r = im.getBoundingClientRect(); if (r.width) seal = [r.left + r.width / 2, r.top + r.height / 2]; }
    const lk = seg(t, 0.35, 1.35), [lx, ly] = seal;
    gl.uniform4f(u.uLock, lx, ly, (70 + 60 * out5(lk)) * st.s, (lk > 0 ? Math.sin(Math.PI * Math.min(1, lk * 1.25)) : 0) * (1 - seg(t, 2.2, 2.6)));
    const on = out3(seg(t, 2.15, 2.6)), flare = in3(seg(t, 2.75, 3.45)), [spx, spy] = [st.x + 1010 * st.s, st.y + 300 * st.s];
    gl.uniform4f(u.uSpark, spx, spy, t < 3.7 ? on * (1 + 0.15 * Math.sin(t * 9) * (1 - flare)) : 0, flare);
    const wa = t < 3.3 ? 0 : t < 5.6 ? seg(t, 3.3, 3.5) : 1 - io3(seg(t, 5.6, 6.3));
    const D = 5.5 * ioS(seg(t, 3.3, 5.9)), sp = (D - 5.5 * ioS(seg(t - 0.02, 3.3, 5.9))) / 0.02;
    gl.uniform3f(u.uWarp, wa, D, sp); gl.uniform2f(u.uWarpC, st.x + 960 * st.s, st.y + 470 * st.s);
    gl.uniform1f(u.uWash, t < 3.3 ? 0 : 0.62 * (1 - out3(seg(t, 3.35, 4.2))) + 0.3 * Math.sin(Math.PI * seg(t, 5.5, 6.3)));
    const leak = pulses(t), [rx0, ry0] = scr(960, ground - BH - 4);
    gl.uniform4f(u.uBeam, rx0, ry0, leak, 0);
    const open = t >= 13, e = seg(t, 13, 13.12), end = 1 - io3(seg(t, 14.6, 16.4)), [ox, oy] = scr(960, ground - BH * 0.6);
    gl.uniform4f(u.uOpen, ox, oy, open ? e : 0, end); gl.uniform1f(u.uPw, lerp(220, 70, seg(t, 13.3, 15.8)));
    gl.uniform1f(u.uRays, open ? e * Math.exp(-(t - 13) * 1.1) * 0.42 : 0);
    const [gx, gy] = scr(960, ground), r1 = out3(seg(t, 13, 14.4)), r2 = out3(seg(t, 13.14, 14.6));
    gl.uniform4f(u.uShock, gx, gy, 60 + 2900 * r1, 60 + 2900 * r2);
    gl.uniform2f(u.uShockA, open && r1 < 1 ? 1 - r1 : 0, open && r2 < 1 ? 0.6 * (1 - r2) : 0);
    gl.uniform1f(u.uFlash, !open ? 0 : t < 13.04 ? seg(t, 13, 13.04) * 0.78 : 0.78 * Math.exp(-(t - 13.04) * 6.5));
    gl.bindVertexArray(buf.fx.v); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ---- the ribbon of light
    const glow = [];
    const h = io3(seg(t, 6.0, 8.5)), tail = clamp(h - 0.46) + seg(t, 8.3, 8.9) * 0.5, fade = 1 - seg(t, 8.6, 9.1);
    if (h > 0 && fade > 0 && tail < h) {
      const pts = []; for (let k = 0; k <= 110; k++) { const q = rib(lerp(tail, h, k / 110)); pts.push([...scr(q[0], q[1]), 0.35 + 0.65 * (k / 110)]); }
      strip(glow, pts, 46 * st.s, LILAC, fade); strip(glow, pts.slice(-50), 26 * st.s, CYAN, fade * 0.8);
    }
    // ---- the gift: drawn in light edge by edge, filled, tied; it strains; it opens
    const yaw = -0.86 + 0.62 * io3(seg(t, 8.4, 12.95)), pitch = 0.3 - 0.06 * io3(seg(t, 9.6, 12.95));
    const wire = seg(t, 8.4, 9.5), fill = out3(seg(t, 9.3, 9.95));
    const jit = t > 10.6 && t < 12.96 ? seg(t, 10.6, 12.96) ** 2 * 13 * Math.sin(t * 95) : 0;
    if (wire > 0 && !open) for (const Cb of [BODY, LID]) {
      const S = Cb.v.map(p => { const q = proj(p, yaw, pitch, [jit, 0, 0]); return scr(q[0], q[1]); });
      EDGES.forEach(([a, b], k) => { const w = clamp(wire * 14 - k * 0.9); if (w > 0) strip(glow, [S[a], lp(S[a], S[b], w)], 14 * st.s, CYAN, 1 - fill); });
    }
    const tris = [], solid = [];
    const lt = open ? seg(t, 13, 13.75) : 0, bodyA = 1 - seg(t, 13.1, 13.6), sink = open ? 50 * out3(seg(t, 13, 13.6)) : 0;
    if (fill > 0 && bodyA > 0) cuboidTris(tris, BODY, yaw, pitch, [jit, sink, 0], fill * bodyA, false);
    let rim = null;
    if (fill > 0 && lt < 1) {
      const lift = open ? [-60 * lt, -900 * out3(lt), -520 * out3(lt)] : [jit, -26 * leak, 0];
      const lyaw = yaw + (open ? 0.5 * lt : 0), lpitch = pitch + (open ? -0.6 * lt : 0);
      cuboidTris(tris, LID, lyaw, lpitch, lift, fill * (1 - seg(t, 13.18, 13.5)), true);
      const bow = seg(t, 9.75, 10.35);
      if (bow > 0) { const top = proj([0, -BH - LH, 0], lyaw, lpitch, lift), tp = scr(top[0], top[1]);
        for (const loop of bowPts(tp, F / top[2] * st.s * cam.z, bow)) strip(solid, loop, 11 * st.s * cam.z * (F / top[2]), BOW, fill * (1 - seg(t, 13.0, 13.2))); }
      if (leak > 0.02 && !open) { const V = BODY.v.map(p => { const q = proj(p, yaw, pitch, [jit, 0, 0]); return scr(q[0], q[1]); }); rim = [4, 5, 6, 7, 4].map(i => V[i]); }
    }
    if (rim) strip(glow, rim, 30 * st.s, CYAN, leak);
    // order: faces, then the bow on top, then all light added over
    drawTris(tris);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); drawStrips(solid, 1);
    gl.blendFunc(gl.ONE, gl.ONE); drawStrips(glow, 0);

    // ---- soft points: the ribbon's head, the snow pulled toward the straining box
    const dots = [];
    if (h > 0 && fade > 0) { const q = rib(h), [hx, hy] = scr(q[0], q[1]); dots.push(hx, hy, 260 * st.s, ...BLUE, 0.9 * fade, hx, hy, 70 * st.s, ...ICE, fade); }
    if (t > 10.2 && t < 13.1) for (const s of SUCK) { const p = seg(t, s.t0, s.t0 + 0.9); if (p <= 0 || p >= 1) continue;
      const r = s.r * (1 - in3(p)), a = s.a + p * 1.5, [px, py] = scr(960 + Math.cos(a) * r, ground - BH * 0.55 + Math.sin(a) * r * 0.55);
      dots.push(px, py, s.s * st.s * 2.2, ...ICE, 0.8 * Math.sin(p * Math.PI)); }
    drawDots(dots);

    // ---- the burst and the homing, all on the GPU
    if (t >= 13) {
      const pp = P.part, [ox0, oy0] = scr(960, ground - BH * 0.6);
      gl.useProgram(pp.p); gl.uniform2f(pp.u.uRes, W, H); gl.uniform2f(pp.u.uO, st.x, st.y); gl.uniform2f(pp.u.uOrig, ox0, oy0);
      gl.uniform1f(pp.u.uT, t); gl.uniform1f(pp.u.uS, st.s); gl.uniform1f(pp.u.uDpr, dpr);
      gl.bindVertexArray(buf.part.v); gl.drawArrays(gl.POINTS, 0, buf.partN);
    }
    gl.bindVertexArray(null);
  }

  // ---------- run ----------
  function tick() {
    const t = (performance.now() - t0) / 1000;
    if (t >= DUR) return stop();
    frame(t); raf = requestAnimationFrame(tick);
  }
  function play(section) {
    stop();
    if (!init()) return;
    sec = section; sky = skyEls(); size(); resetSky(); measure(); measureGround();
    // CSS runs the deck's own pieces (logos, title, icicles, hat, Alf) on this same clock
    sec.classList.remove('op'); void sec.offsetWidth; sec.classList.add('op'); document.documentElement.classList.add('op-run');
    cv.style.display = 'block'; t0 = performance.now(); tick();
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    if (cv) { cv.style.display = 'none'; gl?.clear(gl.COLOR_BUFFER_BIT); }
    resetSky(); document.documentElement.classList.remove('op-run');
    // the cover rests as its finished title (which is where every animation ends); a later arrival plays again
    sec?.classList.remove('op'); sec = null;
  }
  // a covered window pauses rAF: the clock is wall time, so the next frame is simply where the room is;
  // CSS started while hidden may have waited, so put the deck's own pieces back on the same clock
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !raf || !sec) return;
    const ms = performance.now() - t0; sec.getAnimations({ subtree: true }).forEach(a => { a.currentTime = ms; });
  });
  return { play, stop, get busy() { return !!raf; }, DUR, frame: t => { if (init()) { sky = sky || skyEls(); size(); cv.style.display = 'block'; frame(t); } } }; // frame(t): a still, for checks
})();
