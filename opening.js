// The cover's 20-second opening, live: one WebGL2 layer over the real deck, driven by one clock.
// One idea carries it: a single line of light. The room floats over an endless grid; the grid rushes into a warp;
// the warp opens like an iris onto the valley and the line flies out of it; the line draws the gift, wraps it in
// its ribbon and ties the bow; the gift opens and the line unwinds into the sky; the line writes CAREER GROWTH,
// letter by letter, shedding sparks, and comes to rest on the hat.
// The camera moves the deck's own sky (#sky planes); the deck's own logos and title arrive by CSS (deck.css,
// .cover.op) on the same clock. Every frame is a pure function of t. Stage px (1920×1080) map through the
// deck's live fit, so it fills any window.
window.Opening = (() => {
  const VP = [960, 520]; // the vanishing point: the horizon, the warp, the logos
  // Story time (the 20 s the scene is written in) runs through a smooth time warp: the start and the gift's making
  // play slower than written, so nothing arrives suddenly. ds/dt eases between 1, 0.62 (the start) and 0.42 (the gift).
  const RATE = s => Math.min(1 - 0.38 * (1 - smooth(3.0, 3.9, s)), 1 - 0.55 * smooth(3.45, 3.85, s) * (1 - smooth(5.65, 6.05, s)), 1 - 0.3 * smooth(5.9, 6.3, s) * (1 - smooth(8.1, 8.5, s)),
    1 - 0.58 * smooth(8.0, 8.9, s) * (1 - smooth(11.5, 12.3, s)), 1 - 0.35 * smooth(12.8, 13.1, s) * (1 - smooth(14.0, 14.4, s)));
  function smooth(a, b, x) { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return p * p * (3 - 2 * p); }
  const TABLE = (() => { const tb = [0]; let st = 0; while (st < 20) { st += RATE(st) / 240; tb.push(Math.min(20, st)); } return tb; })();
  const DUR = (TABLE.length - 1) / 240; // real seconds
  const story = tr => { const f = Math.max(0, tr) * 240, i = Math.min(TABLE.length - 2, Math.floor(f)); return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * (f - i); };
  const real = s => { let lo = 0, hi = TABLE.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TABLE[m] < s) lo = m; else hi = m; } return hi / 240; };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const io3 = p => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, out3 = p => 1 - (1 - p) ** 3, in3 = p => p * p * p;
  const ioS = p => -(Math.cos(Math.PI * p) - 1) / 2;
  const ICE = [0.92, 0.965, 1], BLUE = [0.26, 0.69, 1], CYAN = [0.22, 0.9, 1], LILAC = [0.78, 0.49, 1], BOW = [0.81, 0.37, 0.97];

  let cv, gl, P = {}, buf = {}, ok = null, raf = 0, t0 = 0, sec = null, W = 0, H = 0, dpr = 1;
  let st = { s: 1, x: 0, y: 0 }, ground = 862, sky = null, seal = { rest: [690, 86], c: [960, 86] }, sealPx = 72;

  // ---------- shaders ----------
  const VS_FULL = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const FS_FX = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 uRes, uO, uVP; uniform float uDpr, uT, uS, uVeil, uWash, uRays, uFlash, uPw, uIris;
uniform vec4 uGrid, uLock, uSpark, uBeam, uOpen, uShock; uniform vec3 uWarp; uniform vec2 uShockA;
const vec3 ICE = vec3(.92,.965,1.), BLUE = vec3(.26,.69,1.), CYAN = vec3(.22,.9,1.), LILAC = vec3(.78,.49,1.);
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int k = 0; k < 4; k++){ s += a * vn(p); p *= 2.03; a *= .5; } return s; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr, q = (p - uO) / uS;
  vec3 C = vec3(0.); float A = 0.; vec3 L = vec3(0.);
  // the night dims; an endless grid, floor and ceiling, recedes to a glowing horizon and rolls in slow waves
  if (uVeil > 0.) { C = vec3(.02, .006, .06) * uVeil; A = uVeil; }
  if (uGrid.x > 0.) {
    float dy = q.y - uVP.y, ady = abs(dy);
    if (ady > 1.5) {
      float z = (dy > 0. ? 300. : 520.) * 900. / ady, x = (q.x - uVP.x) * z / 900.;
      float wob = sin(x * .0016 + uT * .9) * 40. * smoothstep(400., 4000., z);
      vec2 g = vec2((x + wob) / 150., (z + uGrid.y) / 150.), fw = fwidth(g) * 1.2;
      vec2 d = abs(fract(g + .5) - .5) / max(fw, 1e-4);
      float lx = 1. - min(d.x, 1.), lz = (1. - min(d.y, 1.)) * (1. - smoothstep(.6, 1.6, uGrid.z)); // cross lines melt at speed
      float node = (1. - min(max(d.x, d.y) / 2.2, 1.)) * (1. - smoothstep(.6, 1.6, uGrid.z));
      float wave = .5 + .5 * sin(z * .0035 - uT * 2.2 + x * .0011);
      float fog = exp(-z / 5600.) * smoothstep(2., 50., ady), side = dy > 0. ? 1. : .38;
      vec3 gc = mix(BLUE, LILAC, .5 + .5 * sin(z * .0011 + uT * .5));
      L += (gc * max(lx, lz) * (.35 + .65 * wave) + ICE * node * 1.2 + ICE * lx * uGrid.z * .5) * fog * side * uGrid.x;
    }
    L += ((BLUE * .55 + ICE * .35) * exp(-ady / 16.) + LILAC * .2 * exp(-ady / 130.)) * uGrid.x;
  }
  if (uLock.w > 0.) { float d = abs(length(p - uLock.xy) - uLock.z) / uS; L += (ICE * exp(-d * d / 4.) + BLUE * .45 * exp(-d * d / 260.)) * uLock.w; }
  // the warp, from the same vanishing point; it opens like an iris onto the valley
  if (uWarp.x > 0.) {
    vec2 d = q - uVP; float r = length(d), an = atan(d.y, d.x);
    vec3 col = mix(vec3(.15, .32, .84), vec3(.02, .008, .1), smoothstep(0., 1150., r));
    col += vec3(.12, .05, .4) * smoothstep(60., 420., r) * (1. - smoothstep(420., 1150., r)) * .7;
    float n = fbm(vec2(an * 1.6, log(r + 1.) * 2.2 - uWarp.y * 1.4));
    col += (LILAC * .3 * n + CYAN * .12 * (1. - n)) * smoothstep(1400., 160., r);
    float N = 560., u = (an + 3.14159) / 6.28318 * N, bin = floor(u), fa = fract(u);
    float z = fract(h11(bin) - uWarp.y * .32), head = 70. / max(z, .03), tail = 70. / min(1.2, z + min(.5, uWarp.z * .03));
    float along = smoothstep(tail, tail + (head - tail) * .3, r) * (1. - smoothstep(head - 2., head, r));
    float w = 1. - smoothstep(.08, .36, abs(fa - .5)), br = clamp((1. - z) * 1.3, 0., 1.) * clamp(uWarp.z * .6 + .25, 0., 1.);
    vec3 sc = h11(bin + 3.) < .55 ? ICE : mix(BLUE, LILAC, step(.5, h11(bin + 7.)));
    col += sc * along * w * br * 1.7 + ICE * .45 * exp(-r * r / 60000.);
    col = mix(col, vec3(.84, .925, 1.), uWash);
    float hole = uIris > 0. ? smoothstep(uIris - 220., uIris, r) : 1.;
    C = mix(C, col, uWarp.x * hole); A = mix(A, 1., uWarp.x * hole);
    if (uIris > 0.) L += (ICE * .8 + BLUE * .6) * exp(-pow((r - uIris) / 26., 2.)) * uWarp.x * (1. - smoothstep(1600., 2300., uIris));
  }
  // the spark at the end of the grid: a core, a halo, an anamorphic streak, a four-point star
  if (uSpark.z > 0.) {
    vec2 d = (p - uSpark.xy) / uS; float r = length(d), on = uSpark.z, f = uSpark.w;
    L += ICE * exp(-r * r / pow(5. + 36. * f, 2.)) * on * 1.1 + BLUE * exp(-r / (26. + 160. * f)) * .65 * on;
    L += BLUE * exp(-abs(d.y) / (2.5 + 10. * f)) * exp(-abs(d.x) / (240. + 1300. * f)) * on;
    float an = atan(d.y, d.x) + uT * .6; L += ICE * pow(abs(cos(an * 2.)), 90.) * exp(-r / (50. + 400. * f)) * on * .9;
  }
  // light breaking out under the lid
  if (uBeam.z > 0.) {
    vec2 d = (p - uBeam.xy) / uS; float r = length(d), an = atan(-d.y, d.x);
    float up = smoothstep(10., -30., d.y), rays = pow(abs(sin(an * 11. + 1.3)), 16.);
    L += (ICE * .55 + BLUE * .7) * rays * up * exp(-r / (560. * uBeam.z + 1.)) * uBeam.z * smoothstep(0., 60., r);
    L += BLUE * exp(-length(d * vec2(1., 3.2)) / (320. * uBeam.z + 1.)) * uBeam.z * .55;
  }
  // the open: a pillar, god rays, a glow; a shockwave across the snow
  if (uOpen.z > 0.) {
    vec2 d = (p - uOpen.xy) / uS; float e = uOpen.z * uOpen.w, x = abs(d.x) / uPw, r = length(d);
    L += (ICE * exp(-x * x * 7.) * 1.2 + BLUE * exp(-x * x * 1.1) * .42) * e * smoothstep(30., -80., d.y);
    L += BLUE * exp(-r / 520.) * .45 * e + ICE * exp(-r / 160.) * .8 * e;
    float an = atan(d.y, d.x) + uT * .12; L += (ICE * .6 + BLUE * .4) * pow(abs(sin(an * 9.)), 14.) * exp(-r / 950.) * uRays;
  }
  if (uShockA.x + uShockA.y > 0.) {
    vec2 d = (p - uShock.xy) / uS; float rr = length(d * vec2(1., 1. / .13));
    float k = exp(-pow((rr - uShock.z) / (18. + uShock.z * .025), 2.)) * uShockA.x + exp(-pow((rr - uShock.w) / (18. + uShock.w * .025), 2.)) * uShockA.y;
    L += (ICE * .95 + BLUE * .45) * k;
  }
  L += vec3(.93, .965, 1.) * uFlash;
  o = vec4(C + L, A);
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

  // the seal, formed: particles lift off the grid floor, swirl in, and settle on the seal's own pixels (and colours)
  const VS_FORM = `#version 300 es
in vec2 aT; in vec2 aS0; in vec3 aCol; in vec4 aK;   // aT: target in seal units (-.5..+.5), aS0: start (stage px), aK: delay, size, swirl, phase
uniform vec2 uRes, uO; uniform vec3 uSeal; uniform float uT, uS, uDpr; out vec3 vC; out float vA;
float io3(float p){ return p < .5 ? 4. * p * p * p : 1. - pow(-2. * p + 2., 3.) / 2.; }
void main(){
  float h = io3(clamp((uT - aK.x) / 1.05, 0., 1.)), a = (1. - h) * 3.2 * aK.z + uT * 1.7, r = (1. - h) * (1. - h) * 140.;
  vec2 tgt = uSeal.xy + aT * uSeal.z, s = mix(aS0, tgt, h) + vec2(cos(a), sin(a) * .55) * r;
  vec2 X = uO + s * uS;
  vA = smoothstep(aK.x - .25, aK.x + .05, uT) * (1. - smoothstep(1.2, 1.55, uT)) * (.75 + .25 * sin(uT * 15. + aK.w));
  vC = mix(vec3(.85, .93, 1.), aCol, h);
  gl_PointSize = max(1., aK.y * uS * (1. + (1. - h) * 1.4) * uDpr);
  gl_Position = vec4(X.x / uRes.x * 2. - 1., 1. - X.y / uRes.y * 2., 0., 1.);
}`;
  const FS_FORM = `#version 300 es
precision highp float; in vec3 vC; in float vA; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = exp(-d * d * 3.) * (1. - smoothstep(.8, 1., d)); o = vec4(vC * vA * f, 0.); }`;
  let formN = 0;
  // the partners and sponsors: cards floating out of the warp around the comet (one atlas, build/make_bands.py)
  const VS_CARD = `#version 300 es
in vec2 a; uniform vec2 uRes; uniform vec4 uRect, uUV; uniform float uRot; out vec2 vUV;
void main(){ vUV = uUV.xy + (a * .5 + .5) * uUV.zw; vec2 l = a * .5 * uRect.zw; float c = cos(uRot), s = sin(uRot);
  vec2 X = uRect.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y); gl_Position = vec4(X.x / uRes.x * 2. - 1., 1. - X.y / uRes.y * 2., 0., 1.); }`;
  const FS_CARD = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform float uA; uniform vec3 uTint; out vec4 o;
void main(){ vec4 c = texture(uTex, vUV); float a = c.a * uA; o = vec4(c.rgb * uTint * a, a); }`;
  // the comet's dust: shed along its flight through the valley in the partners' and sponsors' colours, it hangs in
  // the air where the comet passed, then pours into the gift as the line draws it
  const VS_DUST = `#version 300 es
in vec2 aS; in vec3 aCol; in vec4 aK;   // aS: where the comet shed it (stage px), aK: shed time, size, swirl, phase
uniform vec2 uRes, uO, uG; uniform vec4 uCam; uniform float uT, uS, uDpr; out vec3 vC; out float vA;
float io3(float p){ return p < .5 ? 4. * p * p * p : 1. - pow(-2. * p + 2., 3.) / 2.; }
void main(){
  float go = 8.05 + .45 * fract(aK.w * 1.37), h = io3(clamp((uT - go) / .95, 0., 1.)), a = h * 5. * aK.z + aK.w;
  vec2 S = aS + vec2(sin(uT * 1.3 + aK.w), cos(uT * 1.1 + aK.w * 1.7)) * 9. * (1. - h);
  vec2 mid = mix(S, uG, .5) + vec2(0., -200.), s = mix(mix(S, mid, h), mix(mid, uG, h), h) + vec2(cos(a), sin(a) * .5) * 60. * sin(3.14159 * h);
  vec2 X = uO + s * uS; X = uCam.xy + (X - uCam.xy) * uCam.z;
  vA = smoothstep(aK.x - .02, aK.x + .18, uT) * (1. - smoothstep(.82, 1., h)) * (.65 + .35 * sin(uT * 16. + aK.w));
  vC = mix(aCol, vec3(.85, .92, 1.), h * .6); gl_PointSize = max(1., aK.y * uS * (1. + .5 * sin(3.14159 * h)) * uDpr);
  gl_Position = vec4(X.x / uRes.x * 2. - 1., 1. - X.y / uRes.y * 2., 0., 1.);
}`;
  // card i: [atlas cell, angle (deg), story time it emerges]; titles: [atlas strip, from, to]
  const CARDS = [[0, 200, 3.62], [1, 340, 3.8], [2, 160, 3.98], [3, 20, 4.16], [4, 270, 4.62], [5, 205, 4.78], [6, 335, 4.94], [7, 155, 5.1], [8, 25, 5.26]];
  const TITLES = [[0, 3.5, 4.62], [1, 4.55, 5.62]];
  let cardTex = null, palette = [[0.92, 0.96, 1]], dustN = 0;
  function loadCards() {
    const im = new Image(); im.onload = () => {
      cardTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, cardTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const c = document.createElement('canvas'); c.width = 180; c.height = 99; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 900, 495, 0, 0, 180, 99);
      const d = x.getImageData(0, 0, 180, 99).data; palette = [];
      for (let i = 0; i < d.length; i += 4) { const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); if (d[i + 3] > 200 && (sat > 70 || d[i] + d[i + 1] + d[i + 2] > 700)) palette.push([d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]); }
      if (!palette.length) palette = [[0.92, 0.96, 1]]; dust();
    }; im.src = 'assets/op-cards.webp';
  }
  function dust() { // 2200 grains along the comet's flight (head() at the time it passed), in the logos' own colours
    const R = rng(41), out = []; for (let i = 0; i < 2200; i++) {
      const te = 5.98 + (8.35 - 5.98) * (i + R()) / 2200, h = head(te); if (!h) continue; const c = palette[Math.floor(R() * palette.length)];
      out.push(h[0] + (R() - 0.5) * 30, h[1] + (R() - 0.5) * 30, ...c, te, 3 + R() * 4.5, (R() - 0.5) * 2, R() * 6.3);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.dust.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW); dustN = out.length / 9;
  }
  function formSeal(src) { // sample the seal image once: 2500 of its pixels, with their colours
    const im = new Image(); im.onload = () => {
      const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, S, S);
      const d = x.getImageData(0, 0, S, S).data, R = rng(19), out = []; let n = 0;
      for (let k = 0; k < 60000 && n < 2500; k++) { const px = Math.floor(R() * S), py = Math.floor(R() * S), i = (py * S + px) * 4; if (d[i + 3] < 150) continue;
        const ang = R() * Math.PI * 2;
        out.push(px / S - 0.5, py / S - 0.5, VP[0] + Math.cos(ang) * (300 + R() * 700), VP[1] + 40 + R() * 520, d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, 0.15 + R() * 0.3, 3 + R() * 3.6, (R() - 0.5) * 2, R() * 6.3); n++; }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.form.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW); formN = n;
    }; im.src = src;
  }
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
      P.fx = prog(VS_FULL, FS_FX); P.strip = prog(VS_STRIP, FS_STRIP); P.tri = prog(VS_TRI, FS_TRI); P.dot = prog(VS_DOT, FS_DOT); P.spark = prog(VS_SPARK, FS_SPARK); P.form = prog(VS_FORM, FS_FORM); P.card = prog(VS_CARD, FS_CARD); P.dust = prog(VS_DUST, FS_FORM);
      buf.fx = vao(P.fx, [['a', 2]], new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      buf.strip = vao(P.strip, [['aP', 2], ['aX', 1], ['aC', 4]]);
      buf.tri = vao(P.tri, [['aP', 2], ['aC', 4]]);
      buf.dot = vao(P.dot, [['aP', 2], ['aS', 1], ['aC', 4]]);
      buf.spark = vao(P.spark, [['aE', 2], ['aV', 2], ['aK', 4], ['aCol', 3]]);
      buf.form = vao(P.form, [['aT', 2], ['aS0', 2], ['aCol', 3], ['aK', 4]]);
      buf.dust = vao(P.dust, [['aS', 2], ['aCol', 3], ['aK', 4]]);
      buf.quad = vao(P.card, [['a', 2]], new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW); loadCards();
      const sealImg = document.querySelector('section.cover .brand img'); if (sealImg) formSeal(sealImg.currentSrc || sealImg.src);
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
    sparks(); if (palette.length > 1) dust();
  }
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- camera and sky ----------
  let cam = { z: 1, fx: 0, fy: 0, sx: 0, sy: 0 };
  const scr = (x, y) => { const X = st.x + x * st.s, Y = st.y + y * st.s; return [cam.fx + (X - cam.fx) * cam.z + cam.sx, cam.fy + (Y - cam.fy) * cam.z + cam.sy]; };
  function skyEls() {
    const q = s => document.querySelector(s);
    return { root: q('#sky'), base: q('#sky .sk-base'), stars: [...document.querySelectorAll('#sky .sk-stars')], aur: q('#sky .sk-aurora'),
      far: q('#sky .d-far'), mid: q('#sky .d-mid'), near: q('#sky .d-near'), front: q('#sky .d-front') };
  }
  function moveSky(t) {
    if (!sky) return;
    const k = t < 3.45 ? 0 : 1 - out3(seg(t, 5.5, 8.6)), u = st.s; // the sky only leaves rest while the warp hides it
    const set = (el, y) => { if (el) el.style.transform = y ? `translate3d(0, ${y.toFixed(1)}px, 0)` : ''; };
    set(sky.base, 140 * k * u); sky.stars.forEach(e => set(e, 40 * k * u)); set(sky.aur, 120 * k * u);
    set(sky.far, 430 * k * u); set(sky.mid, 660 * k * u); set(sky.near, 840 * k * u); set(sky.front, 950 * k * u);
    const tilt = 15 * k, roll = -5 * k * (1 - 0.4 * k), zoomIn = 1 + 0.3 * k; // arrive tilted and rolled, a crane coming level
    sky.root.style.transformOrigin = `${cam.fx.toFixed(1)}px ${cam.fy.toFixed(1)}px`;
    sky.root.style.transform = (k > 0.001 || cam.z !== 1 || cam.sx || cam.sy)
      ? `translate3d(${cam.sx.toFixed(1)}px, ${cam.sy.toFixed(1)}px, 0) perspective(1600px) rotateX(${tilt.toFixed(2)}deg) rotateZ(${roll.toFixed(2)}deg) scale(${(zoomIn * cam.z).toFixed(4)})` : '';
    const dim = 0.86 * out3(seg(t, 0, 0.7)) * (1 - seg(t, 3.4, 3.7)); // the night dims under the logos (the sky itself, so they stay in full colour)
    sky.root.style.opacity = dim > 0.001 ? (1 - dim).toFixed(3) : '';
    if (sky.aur) { sky.aur.style.transition = 'none'; sky.aur.style.opacity = (t > 11.4 && t < 13.4) ? (1 - 0.4 * seg(t, 11.4, 12.8) * (1 - seg(t, 13.0, 13.4))).toFixed(3) : ''; }
  }
  function resetSky() {
    if (!sky) return;
    for (const el of [sky.root, sky.base, sky.aur, sky.far, sky.mid, sky.near, sky.front, ...sky.stars]) if (el) { el.style.transform = ''; el.style.transformOrigin = ''; el.style.opacity = ''; el.style.transition = ''; }
  }

  // ---------- the gift in 3D (stage px) ----------
  const BW = 330, BH = 272, LH = 58, F = 1600, ZC = 1600;
  const yawAt = t => -0.86 + 0.62 * io3(seg(t, 8.4, 12.95)), pitchAt = t => 0.3 - 0.06 * io3(seg(t, 9.6, 12.95));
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
    ['side', 9.95, 10.2, [3, 0, 4, 7], 'up'], ['arm', 10.2, 10.45, [4, 7], [5, 6]], ['arm', 10.55, 10.8, [7, 6], [4, 5]], ['side', 10.8, 11.0, [0, 1, 5, 4], 'down']];
  const mid = (V, a, b) => lp(V[a], V[b], 0.5);
  function bowLoops(top, sc) { // two teardrop loops leaning out from the knot, in stage px
    const loop = sx => { const K = [[0, 0], [sx * 40, -74], [sx * 122, -92], [sx * 130, -46], [sx * 138, -6], [sx * 62, 4], [0, 0]], pts = [];
      for (let k = 0; k <= 32; k++) { const v = k / 32, q = v < 0.5 ? cub(K[0], K[1], K[2], K[3], v * 2) : cub(K[3], K[4], K[5], K[6], v * 2 - 1); pts.push([top[0] + q[0] * sc, top[1] + q[1] * sc]); }
      return pts; };
    return [loop(1), loop(-1)];
  }
  const knot = g => { const top = proj([0, -BH - LH, 0], g.yaw, g.pitch); return { p: [top[0], top[1]], sc: F / top[2] }; };

  // ---------- the line: where its head is at time τ, in stage px ----------
  const ALONG = (pts, u) => { const n = pts.length - 1, f = clamp(u) * n, i = Math.min(n - 1, Math.floor(f)); return lp(pts[i], pts[i + 1], f - i); };
  function head(τ) {
    if (τ < 5.9 || τ > 16.6) return null;
    if (τ < 8.5) { // out of the warp, a sweep round the valley, down to the gift's first corner
      const u = ioS(seg(τ, 5.9, 8.5)) * 3, k = Math.min(2, Math.floor(u)), v = u - k, end = geo(8.5).B[0];
      const S = [[VP, [1350, 640], [1800, 330], [1520, 150]], [[1520, 150], [1180, -10], [330, 60], [360, 330]], [[360, 330], [420, 720], [760, ground + 60], end]];
      return cub(...S[k], v);
    }
    const g = geo(τ), B = g.B, L = g.L;
    if (τ < 9.6) { const f = seg(τ, 8.5, 9.6) * (SEQ.length - 1), i = Math.min(SEQ.length - 2, Math.floor(f)); return lp(B[SEQ[i]], B[SEQ[i + 1]], f - i); }
    if (τ < 9.95) return lp(B[1], mid(B, 3, 0), io3(seg(τ, 9.6, 9.95)));
    for (const [kind, a, b, A, Bb] of BANDS) if (τ < b) {
      if (τ < a) { // the short hops between ribbon passes, along the lid's top edges
        if (kind === 'arm' && a === 10.55) return ALONG([mid(L, 5, 6), L[6].slice(0, 2), mid(L, 6, 7)], seg(τ, 10.45, 10.55));
        return mid(L, 4, 7);
      }
      const p = seg(τ, a, b);
      if (kind === 'side') { const bot = mid(B, A[0], A[1]), top = mid(L, A[3], A[2]); return Bb === 'up' ? lp(bot, top, p) : lp(top, bot, p); }
      return lp(mid(L, A[0], A[1]), mid(L, Bb[0], Bb[1]), p);
    }
    const kn = knot(g);
    if (τ < 11.15) { const from = mid(B, 0, 1), v = io3(seg(τ, 11.0, 11.15)); return cub(from, [from[0], from[1] - 160], [kn.p[0], kn.p[1] - 120], kn.p, v); }
    if (τ < 11.65) { const [l1, l2] = bowLoops(kn.p, kn.sc), u = seg(τ, 11.15, 11.65); return u < 0.5 ? ALONG(l1, u * 2) : ALONG(l2, u * 2 - 1); }
    if (τ < 13.0) return kn.p;
    if (τ < 13.9) { const u = seg(τ, 13.0, 13.9), a = u * Math.PI * 6, r = 150 * (1 - u) + 16; // the ribbon unwinds up into the sky
      return [960 + Math.cos(a) * r, lerp(kn.p[1], 140, io3(u)) + Math.sin(a) * r * 0.22]; }
    if (τ < 14.2) return cub([960, 140], [720, 110], [470, 200], [500, 318], io3(seg(τ, 13.9, 14.2)));
    if (τ < 15.0) return [lerp(500, 1425, seg(τ, 14.2, 15.0)), 318];                 // writes CAREER (deck.css wipe, same pace)
    if (τ < 15.4) return cub([1425, 318], [1720, 380], [180, 420], [290, 505], io3(seg(τ, 15.0, 15.4)));
    if (τ < 16.2) return [lerp(290, 1630, seg(τ, 15.4, 16.2)), 505];                 // writes GROWTH, one letter at a time
    return cub([1630, 505], [1710, 470], [1730, 380], [1690, 392], io3(seg(τ, 16.2, 16.55)));  // and rests on the hat
  }
  const lineGlow = t => t < 11.65 ? 1 : t < 13.0 ? 0.55 + 0.45 * pulses(t) : t < 16.4 ? 1 : 1 - seg(t, 16.4, 16.6);
  function pulses(t) { // heartbeats of light, faster each time, then a held glow into the open
    let p = 0; for (const [a, d] of [[11.75, 0.5], [12.25, 0.4], [12.62, 0.3], [12.85, 0.22]]) if (t > a) p = Math.max(p, Math.exp(-(t - a) / d * 3) * seg(t, a, a + 0.06));
    return t < 13 ? Math.max(p, seg(t, 12.88, 12.99)) : 0;
  }
  function sparks() { // shed along the line's whole flight; positions in stage px, mapped through the camera in the shader
    const R = rng(2026), N = 2600, out = new Float32Array(N * 11); let n = 0;
    for (let i = 0; i < N; i++) {
      const te = 5.95 + (16.55 - 5.95) * (i + R()) / N, h = head(te); if (!h) continue;
      const a = R() * Math.PI * 2, sp = 10 + R() * 55, c = R();
      out.set([h[0], h[1], Math.cos(a) * sp, Math.sin(a) * sp * 0.7 + 12, te, 0.8 + R() * 1.3, 3 + R() * 5.5, R() * 6.3,
        ...(c < 0.5 ? ICE : c < 0.8 ? LILAC : c < 0.93 ? BLUE : [1, 0.8, 0.45])], n * 11); n++;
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
    for (const f of fs) {
      const lit = clamp(0.62 + 0.38 * (-f.n[1] * 0.8 - f.n[0] * 0.35 - f.n[2] * 0.3)), k = 0.72 + 0.28 * lit, base = lidTone ? [0.985, 0.98, 1] : [0.955, 0.95, 0.975];
      quad(out, f.ids.map(i => S[i]), [base[0] * k - 0.03 * (1 - lit), base[1] * k - 0.015 * (1 - lit), base[2] * k, alpha]);
    }
  }
  const SIDEN = { '0,1,5,4': [0, 0, -1], '3,0,4,7': [-1, 0, 0], '1,2,6,5': [1, 0, 0], '2,3,7,6': [0, 0, 1] };
  function ribbon(out, t, g, alpha, bodyOnly) { // the satin the line has laid so far: side bands (body + lid) and the arms over the lid
    const satin = lit => [0.81 * (0.78 + 0.22 * lit), 0.37 * (0.78 + 0.22 * lit), 0.97 * (0.84 + 0.16 * lit), alpha];
    const B = g.B, L = g.L, S = v => scr(v[0], v[1]);
    const sides = [...BANDS.filter(b => b[0] === 'side').map(b => [b[3], b[4], seg(t, b[1], b[2])]), [[1, 2, 6, 5], 'up', seg(t, 10.8, 11.0)], [[2, 3, 7, 6], 'up', seg(t, 10.8, 11.0)]];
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
    const push = io3(seg(t, 9.4, 12.95)) * (1 - io3(seg(t, 13.1, 14.1)));
    cam = { z: 1 + 0.26 * push, fx: st.x + 960 * st.s, fy: st.y + (ground - BH * 0.5) * st.s, sx: 0, sy: 0 };
    if (t > 13) { const e = Math.exp(-(t - 13) * 5.2) * 16 * st.s; cam.sx = e * Math.sin(t * 83); cam.sy = e * Math.cos(t * 67); }
    if (t > 11.7 && t < 12.96) { const j = seg(t, 11.7, 12.96) ** 2 * 4 * st.s; cam.sx += j * Math.sin(t * 91); cam.sy += j * Math.cos(t * 77); }
    if (!still) moveSky(t);

    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // ---- full-screen light: veil, grid, warp, spark, beams, the open
    const f = P.fx, u = f.u; gl.useProgram(f.p);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uT, t); gl.uniform1f(u.uS, st.s); gl.uniform2f(u.uO, st.x, st.y); gl.uniform2f(u.uVP, ...VP);
    gl.uniform1f(u.uVeil, 0);
    // the grid: drifting, then rushing as the logos leave, its cross lines melting into streaks
    const travel = 260 * t + 26000 * in3(seg(t, 2.5, 3.75)), speed = 2.2 * in3(seg(t, 2.5, 3.55));
    gl.uniform4f(u.uGrid, out3(seg(t, 0.1, 1.4)) * (1 - seg(t, 3.35, 3.7)), travel, speed, 0);
    // the seal's ring follows the lockup (deck.css op-lock: held, then up to the header from 2.31 s)
    const lp2 = io3(seg(t, 2.59, 3.5)), sc = lerp(2.3, 1, lp2), ty = 434 * (1 - lp2);
    const sx = seal.c[0] + (seal.rest[0] - seal.c[0]) * sc, sy = seal.c[1] + (seal.rest[1] - seal.c[1]) * sc + ty, lk = seg(t, 1.1, 2.0);
    gl.uniform4f(u.uLock, st.x + sx * st.s, st.y + sy * st.s, (66 + 58 * out3(lk)) * st.s * sc / 2.3, (lk > 0 ? Math.sin(Math.PI * Math.min(1, lk * 1.25)) : 0) * (1 - seg(t, 2.4, 2.8)));
    const on = out3(seg(t, 2.6, 3.0)), flare = in3(seg(t, 3.0, 3.5));
    const comet = t < 3.75 ? 0 : (1 - seg(t, 5.95, 6.3)) * 0.95; // the meteor at the warp's centre, which flies out as the line
    gl.uniform4f(u.uSpark, st.x + VP[0] * st.s, st.y + VP[1] * st.s, t < 3.75 ? on : comet, t < 3.75 ? flare : 0.2 + 0.05 * Math.sin(t * 9));
    const wa = t < 3.3 ? 0 : seg(t, 3.3, 3.55), D = 5.5 * ioS(seg(t, 3.3, 6.2)), sp = (D - 5.5 * ioS(seg(t - 0.02, 3.3, 6.2))) / 0.02;
    gl.uniform3f(u.uWarp, t < 6.5 ? wa : 0, D, sp);
    gl.uniform1f(u.uIris, t < 5.45 ? 0 : 20 + 2400 * io3(seg(t, 5.45, 6.45)));
    gl.uniform1f(u.uWash, t < 3.3 ? 0 : 0.4 * (1 - out3(seg(t, 3.35, 4.3))));
    const leak = pulses(t), [bx0, by0] = scr(960, ground - BH - 4);
    gl.uniform4f(u.uBeam, bx0, by0, leak, 0);
    const open = t >= 13, e = seg(t, 13, 13.12), end = 1 - smooth(13.25, 14.55, t), [ox, oy] = scr(960, ground - BH * 0.6);
    gl.uniform4f(u.uOpen, ox, oy, open ? e : 0, end); gl.uniform1f(u.uPw, lerp(200, 46, smooth(13.15, 14.5, t)));
    gl.uniform1f(u.uRays, open ? e * Math.exp(-(t - 13) * 0.9) * 0.36 * (1 - smooth(13.8, 14.6, t)) : 0);
    const [gx, gy] = scr(960, ground), r1 = out3(seg(t, 13, 14.4)), r2 = out3(seg(t, 13.14, 14.6));
    gl.uniform4f(u.uShock, gx, gy, 60 + 2900 * r1, 60 + 2900 * r2);
    gl.uniform2f(u.uShockA, open && r1 < 1 ? 1 - r1 : 0, open && r2 < 1 ? 0.6 * (1 - r2) : 0);
    gl.uniform1f(u.uFlash, !open ? 0 : t < 13.04 ? seg(t, 13, 13.04) * 0.6 : 0.6 * Math.exp(-(t - 13.04) * 6.5));
    gl.bindVertexArray(buf.fx.v); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // ---- the partners, then the sponsors, float out of the warp around the comet, hover, and rush past
    if (cardTex && t > 3.45 && t < 6.5) {
      const cp = P.card; gl.useProgram(cp.p); gl.uniform2f(cp.u.uRes, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cardTex); gl.uniform1i(cp.u.uTex, 0);
      gl.bindVertexArray(buf.quad.v); const V = [st.x + VP[0] * st.s, st.y + VP[1] * st.s];
      for (const [k, a0, b0] of TITLES) { const al = seg(t, a0, a0 + 0.25) * (1 - seg(t, b0 - 0.3, b0)); if (al <= 0) continue;
        const sc = 1.0 + 0.06 * seg(t, a0, b0); gl.uniform4f(cp.u.uUV, 0, (495 + 40 * k) / 575, 1, 40 / 575); gl.uniform1f(cp.u.uRot, 0);
        for (const [dx, dy, tint, aa] of [[0, 4, 0.05, 0.75], [0, 0, 1, 1]]) { // a dark shadow under the white, so it reads on the warp's light
          gl.uniform4f(cp.u.uRect, V[0] + dx * st.s, V[1] + (232 + dy) * st.s, 900 * sc * st.s, 40 * sc * st.s); gl.uniform3f(cp.u.uTint, tint, tint, tint * 1.6); gl.uniform1f(cp.u.uA, al * aa); gl.drawArrays(gl.TRIANGLES, 0, 6); } }
      gl.uniform3f(cp.u.uTint, 1, 1, 1);
      for (const [cell, deg, ti] of CARDS) { const q = seg(t, ti, ti + 1.05); if (q <= 0 || q >= 1) continue;
        const grow = out3(seg(q, 0, 0.5)), pass = in3(seg(q, 0.62, 1)), r = (20 + 340 * grow + 1150 * pass) * st.s, sc = (0.12 + 1.13 * grow) * (1 + 2.3 * pass), an = deg * Math.PI / 180;
        gl.uniform4f(cp.u.uRect, V[0] + Math.cos(an) * r * 1.55, V[1] + Math.sin(an) * r * 0.86, 300 * sc * st.s, 165 * sc * st.s);
        gl.uniform4f(cp.u.uUV, (cell % 3) * 300 / 900, Math.floor(cell / 3) * 165 / 575, 300 / 900, 165 / 575); gl.uniform1f(cp.u.uRot, 0.05 * Math.sin(cell * 1.7) * (1 - grow * 0.6));
        gl.uniform1f(cp.u.uA, seg(q, 0, 0.12) * (1 - seg(q, 0.8, 1))); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    }

    // ---- the gift: drawn in light, filled, wrapped by the line, strained, opened
    const glow = [], tris = [], solid = [];
    const jit = t > 11.7 && t < 12.96 ? seg(t, 11.7, 12.96) ** 2 * 13 * Math.sin(t * 95) : 0;
    const lt = open ? seg(t, 13, 13.75) : 0, lidLift = open ? [-60 * lt, -900 * out3(lt), -520 * out3(lt)] : [jit, -26 * leak, 0];
    const g = geo(t, [jit, open ? 50 * out3(seg(t, 13, 13.6)) : 0, 0], lidLift);
    const fill = out3(seg(t, 9.5, 10.0)), bodyA = 1 - seg(t, 13.1, 13.6), lidA = 1 - seg(t, 13.18, 13.5);
    if (t > 8.5 && !open) { // the wire the line has drawn, fading as the faces fill
      const f2 = seg(t, 8.5, 9.6) * (SEQ.length - 1), S = g.B.map(v => scr(v[0], v[1]));
      for (let i = 0; i < SEQ.length - 1 && i < f2; i++) strip(glow, [S[SEQ[i]], lp(S[SEQ[i]], S[SEQ[i + 1]], Math.min(1, f2 - i))], 12 * st.s, CYAN, 1 - fill);
    }
    if (fill > 0 && bodyA > 0) faces(tris, BODY, g.B, g.yaw, g.pitch, fill * bodyA, false);
    if (fill > 0 && lidA > 0) faces(tris, LID, open ? LID.v.map(p => proj(p, g.yaw + 0.5 * lt, g.pitch - 0.6 * lt, lidLift)) : g.L, open ? g.yaw + 0.5 * lt : g.yaw, open ? g.pitch - 0.6 * lt : g.pitch, fill * lidA, true);
    if (fill > 0 && !open) ribbon(tris, t, g, fill);
    else if (open && bodyA > 0) ribbon(tris, 20, g, bodyA, true);
    const bow = seg(t, 11.15, 11.65);
    if (bow > 0 && lidA > 0) {
      const kn = open ? (() => { const tp = proj([0, -BH - LH, 0], g.yaw + 0.5 * lt, g.pitch - 0.6 * lt, lidLift); return { p: [tp[0], tp[1]], sc: F / tp[2] }; })() : knot(g);
      const [l1, l2] = bowLoops(kn.p, kn.sc), w = 11 * kn.sc * st.s * cam.z, a = lidA * (1 - seg(t, 13.0, 13.2));
      strip(solid, l1.slice(0, Math.max(2, Math.round(33 * clamp(bow * 2)))).map(v => scr(v[0], v[1])), w, BOW, a);
      if (bow > 0.5) strip(solid, l2.slice(0, Math.max(2, Math.round(33 * clamp(bow * 2 - 1)))).map(v => scr(v[0], v[1])), w, BOW, a);
    }
    if (leak > 0.02 && !open) { const S = g.B.map(v => scr(v[0], v[1])); strip(glow, [4, 5, 6, 7, 4].map(i => S[i]), 30 * st.s, CYAN, leak); }

    // ---- the line itself: its last 0.42 s as a tapering comet of light
    const lg = lineGlow(t), trail = [], writing = seg(t, 13.6, 14.1) * (1 - seg(t, 16.3, 16.6)), tl = 0.6 + 0.2 * writing;
    if (t > 5.9 && t < 16.6) for (let k = 48; k >= 0; k--) { const τ = t - tl * k / 48, h = τ > 5.9 ? head(τ) : null; if (h) trail.push([...scr(h[0], h[1]), 0.15 + 0.85 * (1 - k / 48)]); }
    if (trail.length > 1) { strip(glow, trail, (46 + 18 * writing) * st.s, LILAC, lg); strip(glow, trail.slice(-18), (24 + 8 * writing) * st.s, CYAN, lg * 0.9); }
    // light painting: what the line has written glows on for a moment under the words
    for (const [a, b] of [[14.2, 15.0], [15.4, 16.2]]) if (t > a && t < b + 1.4) {
      const pts = []; for (let k = 0; k <= 60; k++) { const τ = lerp(a, Math.min(t, b), k / 60), h = head(τ); pts.push([...scr(h[0], h[1]), 1, Math.exp(-(t - τ) / 0.7)]); }
      strip(glow, pts, 22 * st.s, BLUE, 0.55 * (1 - seg(t, b + 0.6, b + 1.4)));
    }

    // ---- the line's head, the sparks it sheds
    const dots = [], hh = t > 5.9 && t < 16.6 ? head(t) : null;
    if (hh) { const [hx, hy] = scr(hh[0], hh[1]); dots.push(hx, hy, (230 + 90 * writing) * st.s, ...BLUE, 0.85 * lg, hx, hy, (64 + 30 * writing) * st.s, ...ICE, lg);
      if (writing > 0) strip(glow, [[hx - 170 * st.s, hy], [hx, hy], [hx + 170 * st.s, hy]], 6 * st.s, ICE, 0.7 * writing * lg); } // the tip flares
    draw(P.tri, buf.tri, tris, 6);
    draw(P.strip, buf.strip, solid, 7, 1);
    gl.blendFunc(gl.ONE, gl.ONE); draw(P.strip, buf.strip, glow, 7, 0);
    draw(P.dot, buf.dot, dots, 7, 0, gl.POINTS);
    if (t > 5.95 && t < 9.6 && dustN) {
      gl.blendFunc(gl.ONE, gl.ONE); const dp = P.dust; gl.useProgram(dp.p); gl.uniform2f(dp.u.uRes, W, H); gl.uniform2f(dp.u.uO, st.x, st.y);
      gl.uniform2f(dp.u.uG, 960, ground - BH * 0.55); gl.uniform4f(dp.u.uCam, cam.fx, cam.fy, cam.z, 0); gl.uniform1f(dp.u.uT, t); gl.uniform1f(dp.u.uS, st.s); gl.uniform1f(dp.u.uDpr, dpr);
      gl.bindVertexArray(buf.dust.v); gl.drawArrays(gl.POINTS, 0, dustN);
    }
    gl.blendFunc(gl.ONE, gl.ONE);
    // the seal, formed out of particles off the grid (0.1-1.55 s); the deck's own seal fades in where they land
    if (t < 1.6 && formN) {
      const fp = P.form; gl.useProgram(fp.p); gl.uniform2f(fp.u.uRes, W, H); gl.uniform2f(fp.u.uO, st.x, st.y);
      gl.uniform3f(fp.u.uSeal, sx, sy, sealPx * sc); gl.uniform1f(fp.u.uT, t); gl.uniform1f(fp.u.uS, st.s); gl.uniform1f(fp.u.uDpr, dpr);
      gl.bindVertexArray(buf.form.v); gl.drawArrays(gl.POINTS, 0, formN);
    }
    if (t > 5.9 && buf.sparkN) {
      const sp2 = P.spark; gl.useProgram(sp2.p); gl.uniform2f(sp2.u.uRes, W, H); gl.uniform2f(sp2.u.uO, st.x, st.y);
      gl.uniform4f(sp2.u.uCam, cam.fx, cam.fy, cam.z, cam.sx); gl.uniform1f(sp2.u.uT, t); gl.uniform1f(sp2.u.uS, st.s); gl.uniform1f(sp2.u.uDpr, dpr);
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
    frame(story(t)); raf = requestAnimationFrame(tick);
  }
  function play(section) {
    stop();
    if (!init()) return;
    sec = section; sky = skyEls(); resetSky(); size();
    // where the seal rests in the header, before the lockup moves it (stage px): its ring is computed from this, no reads per frame
    const im = sec.querySelector('.brand img'), br = sec.querySelector('.brand');
    if (im && br) { const r = im.getBoundingClientRect(), b = br.getBoundingClientRect();
      seal = { rest: [(r.left + r.width / 2 - st.x) / st.s, (r.top + r.height / 2 - st.y) / st.s], c: [(b.left + b.width / 2 - st.x) / st.s, (b.top + b.height / 2 - st.y) / st.s] }; sealPx = r.height / st.s; }
    // the deck's own pieces (deck.css .cover.op) get their times through the same warp
    const T = (k, s) => sec.style.setProperty(k, real(s).toFixed(3) + 's'), D = (k, a, b) => sec.style.setProperty(k, (real(b) - real(a)).toFixed(3) + 's');
    T('--t-lock', 2.59); D('--d-lock', 2.59, 3.5); T('--t-seal', 1.12); D('--d-seal', 1.12, 1.57); T('--t-chip', 1.35); D('--d-chip', 1.35, 2.15);
    T('--t-word', 1.6); D('--d-word', 1.6, 2.55); T('--t-wipe', 14.2); T('--t-g', 15.476); T('--t-hat', 16.45); T('--t-ice', 16.65);
    T('--t-tag', 16.9); T('--t-meta', 17.3); T('--t-alf', 17.9);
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
  const warm = () => { if (raf || !init()) return; size(); frame(13.5, true); frame(15.2, true); gl.finish(); gl.clear(gl.COLOR_BUFFER_BIT);
    document.querySelectorAll('section.cover img').forEach(i => i.decode?.().catch(() => {})); }; // and the cover's pictures, decoded before they're needed
  if (document.readyState === 'complete') (window.requestIdleCallback || setTimeout)(warm); else addEventListener('load', () => (window.requestIdleCallback || setTimeout)(warm));
  return { play, stop, get busy() { return !!raf; }, DUR,
    frame: tr => { if (init()) { sky = sky || skyEls(); size(); cv.style.display = 'block'; frame(story(tr)); } } }; // frame(real t): a still, for checks and renders
})();
