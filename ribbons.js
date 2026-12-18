// Flowing metallic silk ribbons for sponsor tiers (#lunch, #egress badge mode; #elevate, #verve, #td hero mode).
// One shared singleton WebGL2 canvas (with graceful Canvas 2D fallback) moved to the active slide host.
// Pure layout-space measurement (immune to #egress 3D CSS transforms) and exact integer-harmonic phi looping.
window.Ribbons = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const MAX_PIXELS = 880000;
  // aP.x, aP.y, aV, aU, aF, aDepth, aNotch (0=body, 0..1=tip notch prog), aCrest (0=ribbon, 1=text crest)
  const STRIDE = 8;
  // aP.x, aP.y, aUV.x, aUV.y, aCol.r, aCol.g, aCol.b, aInt
  const FLARE_STRIDE = 8;
  const REDUCED_T = 1.6;
  const REDUCED_PHI = 0.65;

  // Metallic silk palettes calibrated so #240046 dark royal-violet text stays >= 8:1 on center crests.
  const PALETTES = {
    gold: {
      deep: [0.46, 0.27, 0.05], // rich burnished antique gold (never muddy brown)
      mid:  [0.95, 0.72, 0.22],
      lit:  [1.00, 0.89, 0.54],
      spec: [1.00, 0.98, 0.88],
      selv: [1.00, 0.95, 0.74],
      flare:[1.00, 0.92, 0.60],
      hex:  ['#75450D', '#F2B838', '#FFE38A', '#FFFAE0', '#FFF2BD'],
      crestBias: 0.36,
    },
    silver: {
      deep: [0.32, 0.36, 0.49], // luminous brushed slate reverse
      mid:  [0.74, 0.79, 0.90],
      lit:  [0.92, 0.95, 1.00],
      spec: [1.00, 1.00, 1.00],
      selv: [0.89, 0.96, 1.00],
      flare:[0.91, 0.97, 1.00],
      hex:  ['#525C7D', '#BDC9E6', '#EBF2FF', '#FFFFFF', '#E3F5FF'],
      crestBias: 0.30,
    },
    inkind: {
      deep: [0.31, 0.10, 0.52], // luminous velvet plum reverse
      mid:  [0.70, 0.42, 0.95],
      lit:  [0.92, 0.78, 1.00],
      spec: [0.99, 0.96, 1.00],
      selv: [0.74, 0.95, 1.00], // subtle shot-silk cyan-ice selvedge matching opening.js
      flare:[0.95, 0.86, 1.00],
      hex:  ['#4F1A85', '#B36BF2', '#EBC7FF', '#FCF5FF', '#BDF2FF'],
      crestBias: 0.60, // keeps amethyst crest comfortably above 8.5:1 under #240046
    },
  };

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const smooth = (a, b, x) => {
    const p = clamp((x - a) / (b - a));
    return p * p * (3 - 2 * p);
  };
  const smoother = (a, b, x) => {
    const p = clamp((x - a) / (b - a));
    return p * p * p * (p * (p * 6 - 15) + 10);
  };
  const spring = u => (u <= 0 ? 0 : Math.max(0, 1 - Math.exp(-5.0 * u) * Math.cos(7.5 * u)));
  const calmMQ = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  function cub(a, b, c, d, t) {
    const m = 1 - t;
    const m2 = m * m, t2 = t * t;
    return [
      m2 * m * a[0] + 3 * m2 * t * b[0] + 3 * m * t2 * c[0] + t2 * t * d[0],
      m2 * m * a[1] + 3 * m2 * t * b[1] + 3 * m * t2 * c[1] + t2 * t * d[1],
    ];
  }

  function rgbStr(c, a = 1) {
    return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;
  }

  // ---------- GLSL ES 3.00 shaders: pure liquid metallic silk (zero stitch lines, zero moire grain) ----------
  const VS_RIB = `#version 300 es
in vec2 aP;
in float aV, aU, aF, aDepth, aNotch, aCrest;
uniform vec2 uRes, uOffset;
out float vV, vU, vF, vDepth, vNotch, vCrest, vNx;
void main() {
  vec2 p = aP + uOffset;
  vV = aV;
  vU = aU;
  vF = aF;
  vDepth = aDepth;
  vNotch = aNotch;
  vCrest = aCrest;
  vNx = p.x / max(uRes.x, 1.0);
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

  const FS_RIB = `#version 300 es
precision highp float;
in float vV, vU, vF, vDepth, vNotch, vCrest, vNx;
uniform vec3 uDeep, uMid, uLit, uSpec, uSelv;
uniform float uPhase, uCrestBias, uShadow, uSheenBoost, uAlpha;
out vec4 o;
void main() {
  float x = abs(vV);
  float aaV = max(fwidth(vV), 0.015) * 1.35;
  float edge = 1.0 - smoothstep(1.0 - aaV, 1.0, x);

  // Pixel-proportional concave swallowtail V-notch cutout (vNotch ramps 0 -> 1 inside tip zone)
  float cut = 1.0;
  float notchRim = 0.0;
  if (vNotch > 0.001) {
    float cutU = pow(max(x, 0.0001), 0.86);
    float aaU = max(fwidth(vNotch), 0.014) * 1.45;
    cut = 1.0 - smoothstep(cutU - aaU, cutU + aaU, vNotch);
    notchRim = smoothstep(cutU - 0.16, cutU, vNotch) * cut;
  }

  float mask = edge * cut * uAlpha;
  if (mask <= 0.001) discard;

  if (uShadow > 0.5) {
    float sa = (1.0 - x * x * 0.58) * 0.34 * mix(0.65, 1.0, vDepth) * mask;
    o = vec4(vec3(0.04, 0.005, 0.10) * sa, sa);
    return;
  }

  float isCrest = clamp(vCrest, 0.0, 1.0);
  float f = abs(vF);
  float back = smoothstep(0.08, -0.22, vF);
  float round = 1.0 - x * x;
  float topLit = 0.58 + 0.42 * (0.5 - 0.5 * vV);

  // Liquid satin shimmer (low-frequency only -> zero concentric moire stripes on curved bows!)
  float silkFlow = sin(vV * 2.5 + sin(vU * 5.2) * 0.45) * 0.5 + 0.5;
  float silkMod = mix(0.95, 1.05, silkFlow * (1.0 - isCrest * 0.45));

  // Front satin vs luminous burnished reverse (rich antique tone, never muddy brown)
  float fCurve = pow(max(f, 0.0001), 0.65);
  vec3 frontCol = mix(uDeep * 1.04, uMid, 0.28 + 0.72 * fCurve * (0.78 + 0.22 * topLit));
  frontCol = mix(frontCol, uLit, smoothstep(0.24, 0.94, f) * (0.45 + 0.55 * round) * (0.68 + 0.32 * topLit));
  vec3 backCol = mix(uDeep * 0.90, mix(uDeep, uMid, 0.76), 0.20 + 0.74 * f * (0.66 + 0.34 * round));
  vec3 bodyCol = mix(frontCol, backCol, back);

  // Smooth specular ridge running down the silk curve
  float dSpec = vV + 0.18;
  float specBand = exp(-(dSpec * dSpec) * 8.5);
  bodyCol += uSpec * specBand * smoothstep(0.25, 0.95, f) * (1.0 - back) * 0.32;
  // Clean specular peak and luminous shot-silk edge-on twist flash
  bodyCol += uSpec * pow(max(f, 0.0001), 9.0) * (1.0 - back) * (0.20 + 0.20 * round);
  bodyCol += uSelv * exp(-f * f * 24.0) * 0.36 * (1.0 - isCrest * 0.85);

  // Center crest satin cradling dark #240046 text (>= 8.5:1 across all three tiers)
  float dc = vV + 0.26;
  float crestCurve = exp(-(dc * dc) * 2.8);
  float edgeFall = smoothstep(0.66, 1.0, x);
  vec3 crestCol = mix(uMid, uLit, clamp(uCrestBias + 0.50 * crestCurve + 0.16 * (1.0 - edgeFall), 0.0, 1.0));
  crestCol = mix(crestCol, mix(uMid, uDeep, 0.18), edgeFall * 0.30);
  crestCol += uSpec * crestCurve * 0.18;

  // Diagonal silk-fold crease highlight near the shoulder transition (0.15 < isCrest < 0.85)
  float shoulder = isCrest * (1.0 - isCrest) * 4.0;
  vec3 c = mix(bodyCol, crestCol, isCrest) * silkMod;
  c = mix(c, c * 0.92 + uLit * 0.12, shoulder * 0.38);

  // Coherent periodic light blade gliding smoothly across the entire ribbon span
  float bladePos = fract(vNx * 0.90 - uPhase);
  float db = bladePos - 0.5;
  float sheen = exp(-(db * db) * 40.0);
  float sheenWide = exp(-(db * db) * 9.5);
  c += mix(uSpec, uLit, 0.30) * (sheen * 0.36 + sheenWide * 0.12) * uSheenBoost * (0.48 + 0.52 * round) * (1.0 - back * 0.48);

  // Delicate luminous selvedge edge & snipped swallowtail cut highlight
  c += uSelv * smoothstep(0.78, 1.0, x) * mix(0.28, 0.16, back);
  c += uSelv * notchRim * 0.16;

  // Gentle depth separation (bright & airy so back loops stay sumptuous silk)
  c *= mix(0.76, 1.0, vDepth);

  o = vec4(c * mask, mask);
}`;

  const VS_FLARE = `#version 300 es
in vec2 aP, aUV;
in vec3 aCol;
in float aInt;
uniform vec2 uRes;
out vec2 vUV;
out vec3 vCol;
out float vInt;
void main() {
  vUV = aUV;
  vCol = aCol;
  vInt = aInt;
  gl_Position = vec4(aP.x / uRes.x * 2.0 - 1.0, 1.0 - aP.y / uRes.y * 2.0, 0.0, 1.0);
}`;

  const FS_FLARE = `#version 300 es
precision highp float;
in vec2 vUV;
in vec3 vCol;
in float vInt;
out vec4 o;
void main() {
  float r = length(vUV);
  float fade = 1.0 - smoothstep(0.72, 1.0, r);
  float core = exp(-r * r * 52.0) * 0.72;
  float halo = exp(-r * r * 7.5) * 0.18;
  float sp = exp(-abs(vUV.y) * 28.0) * exp(-abs(vUV.x) * 3.0)
           + exp(-abs(vUV.x) * 28.0) * exp(-abs(vUV.y) * 3.0);
  vec2 d = vec2(vUV.x + vUV.y, vUV.x - vUV.y) * 0.7071;
  float sp2 = (exp(-abs(d.y) * 36.0) * exp(-abs(d.x) * 6.0)
             + exp(-abs(d.x) * 36.0) * exp(-abs(d.y) * 6.0)) * 0.30;
  float spikes = sp + sp2;
  vec3 c = vCol * (halo + spikes * 0.68) + vec3(1.0, 0.99, 0.96) * (core + spikes * 0.48);
  o = vec4(c * fade * vInt, 0.0);
}`;

  // ---------- Singleton state ----------
  let cv = null, gl = null, ctx2d = null;
  let backend = 'none'; // 'webgl2' | '2d' | 'none'
  let P = null, buf = null;
  let ribData = new Float32Array(2400 * STRIDE);
  let flareData = new Float32Array(72 * FLARE_STRIDE);

  let activeSec = null, activeHost = null, activeMode = null;
  let metrics = null;
  let scale = 1, bw = 0, bh = 0;
  let raf = 0, retryRaf = 0, retryCount = 0;
  let tStart = 0, playing = false, hiddenPaused = false;
  let lastState = { tSec: 0, phi: 0, introP: 1, isSponsor: false, staticOnly: false };

  function compileProgram(vsSrc, fsSrc) {
    const mk = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'shader compile failed');
      }
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || 'program link failed');
    }
    const u = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u, a: n => gl.getAttribLocation(p, n) };
  }

  function makeVao(pr, layout) {
    const v = gl.createVertexArray();
    const b = gl.createBuffer();
    const strideBytes = layout.reduce((s, l) => s + l[1], 0) * 4;
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, 4, gl.DYNAMIC_DRAW);
    let off = 0;
    for (const [name, size] of layout) {
      const loc = pr.a(name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, strideBytes, off);
      }
      off += size * 4;
    }
    gl.bindVertexArray(null);
    return { v, b };
  }

  function styleCanvas(el, mode) {
    el.className = mode === 'hero' ? 'rb-gl rb-gl-hero' : 'rb-gl rb-gl-badge';
    el.setAttribute('aria-hidden', 'true');
    el.style.position = 'absolute';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '0';
  }

  function onContextLost(e) {
    e.preventDefault();
    if (backend !== 'webgl2') return;
    const oldHost = activeHost;
    const oldMode = activeMode;
    gl = null; P = null; buf = null;
    initCanvas('2d', oldMode);
    if (oldHost && cv && backend === '2d') {
      oldHost.insertBefore(cv, oldHost.firstChild);
      sizeCanvas();
      renderCurrent();
    } else if (oldHost) {
      oldHost.classList.remove('has-rb-gl');
    }
  }

  function initCanvas(prefer = 'webgl2', mode = 'badge') {
    if (cv && backend === prefer) {
      styleCanvas(cv, mode);
      return true;
    }
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);

    const el = document.createElement('canvas');
    styleCanvas(el, mode);

    if (prefer === 'webgl2') {
      try {
        const ctx = el.getContext('webgl2', {
          alpha: true,
          premultipliedAlpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        });
        if (ctx) {
          gl = ctx;
          ctx2d = null;
          P = {
            rib: compileProgram(VS_RIB, FS_RIB),
            flare: compileProgram(VS_FLARE, FS_FLARE),
          };
          buf = {
            rib: makeVao(P.rib, [['aP', 2], ['aV', 1], ['aU', 1], ['aF', 1], ['aDepth', 1], ['aNotch', 1], ['aCrest', 1]]),
            flare: makeVao(P.flare, [['aP', 2], ['aUV', 2], ['aCol', 3], ['aInt', 1]]),
          };
          el.addEventListener('webglcontextlost', onContextLost, false);
          cv = el;
          backend = 'webgl2';
          return true;
        }
      } catch (err) {
        console.warn('ribbons: WebGL2 unavailable, using Canvas 2D fallback', err);
        gl = null; P = null; buf = null;
      }
    }

    const c2 = el.getContext('2d');
    if (c2) {
      cv = el;
      gl = null;
      ctx2d = c2;
      backend = '2d';
      return true;
    }
    cv = null;
    gl = null;
    ctx2d = null;
    backend = 'none';
    return false;
  }

  function ensureBackend(mode) {
    if (backend === 'webgl2' || backend === '2d') {
      styleCanvas(cv, mode);
      return true;
    }
    return initCanvas('webgl2', mode);
  }

  // ---------- Transform-immune layout-space geometry measurement ----------
  function offsetInHost(el, host) {
    let x = 0, y = 0, cur = el;
    while (cur && cur !== host) {
      x += cur.offsetLeft || 0;
      y += cur.offsetTop || 0;
      cur = cur.offsetParent;
    }
    if (cur === host) {
      return { x, y, w: el.offsetWidth || 0, h: el.offsetHeight || 0 };
    }
    const hr = host.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const sx = host.offsetWidth ? hr.width / host.offsetWidth : 1;
    const sy = host.offsetHeight ? hr.height / host.offsetHeight : 1;
    return {
      x: (er.left - hr.left) / (sx || 1),
      y: (er.top - hr.top) / (sy || 1),
      w: er.width / (sx || 1),
      h: er.height / (sy || 1),
    };
  }

  function tierKeyOf(el) {
    if (!el) return 'gold';
    const node = el.classList && (el.classList.contains('t-gold') || el.classList.contains('t-silver') || el.classList.contains('t-inkind'))
      ? el
      : (el.closest ? el.closest('.t-gold, .t-silver, .t-inkind') : null);
    if (!node) return 'gold';
    if (node.classList.contains('t-silver')) return 'silver';
    if (node.classList.contains('t-inkind')) return 'inkind';
    return 'gold';
  }

  function modeAndHost(sec) {
    if (!sec) return null;
    const logos = sec.querySelector('.logos');
    if (logos && logos.querySelector('.rb')) return { mode: 'badge', host: logos };
    const tier = sec.querySelector('.tier');
    if (tier && tier.querySelector('.band')) return { mode: 'hero', host: tier };
    return null;
  }

  function measureHost(sec, mode, host) {
    if (getComputedStyle(host).position === 'static') {
      host.style.position = 'relative';
    }
    if (mode === 'badge') {
      const rbs = [...host.querySelectorAll('.rb')];
      if (!rbs.length) return null;
      const hostW = host.offsetWidth;
      const hostH = host.offsetHeight;
      if (!hostW || !hostH) return null;

      let minL = Infinity, maxR = -Infinity, minT = Infinity, maxB = -Infinity;
      const items = rbs.map((rb, idx) => {
        const box = offsetInHost(rb, host);
        const tg = rb.closest('.tg');
        const tgBox = tg ? offsetInHost(tg, host) : { x: 0, w: hostW };
        const pad = tgBox.w > 460 ? 18 : 6;
        const spanL = tgBox.x + pad;
        const spanR = tgBox.x + tgBox.w - pad;
        minL = Math.min(minL, spanL, box.x - 16);
        maxR = Math.max(maxR, spanR, box.x + box.w + 16);
        minT = Math.min(minT, box.y);
        maxB = Math.max(maxB, box.y + box.h);
        return {
          idx,
          tierKey: tierKeyOf(tg || rb),
          cx: box.x + box.w * 0.5,
          cy: box.y + box.h * 0.5,
          w: box.w,
          h: box.h,
          spanL,
          spanR,
          tgW: tgBox.w,
        };
      });
      const left = Math.max(-16, Math.floor(minL - 12));
      const right = Math.min(hostW + 16, Math.ceil(maxR + 12));
      const top = Math.floor(minT - 40);
      const bottom = Math.min(hostH + 12, Math.ceil(maxB + 22));
      return {
        mode: 'badge',
        hostW,
        hostH,
        left,
        top,
        cssW: Math.max(120, right - left),
        cssH: Math.max(80, bottom - top),
        items,
      };
    }

    // Hero mode: wide airy bounds so long curving streamers & top bow never clip
    const band = host.querySelector('.band');
    const tierW = host.offsetWidth;
    const tierH = host.offsetHeight;
    if (!tierW || !tierH) return null;
    const b = band ? offsetInHost(band, host) : { x: 0, y: 50, w: tierW, h: 100 };
    const left = -380;
    const top = -150;
    const cssW = Math.round(tierW + 760);
    const cssH = Math.round(tierH + 295);
    return {
      mode: 'hero',
      hostW: tierW,
      hostH: tierH,
      left,
      top,
      cssW,
      cssH,
      items: [{
        idx: 0,
        tierKey: tierKeyOf(sec),
        cx: b.x + b.w * 0.5,
        cy: b.y + b.h * 0.5,
        w: b.w,
        h: b.h,
      }],
    };
  }

  function sizeCanvas() {
    if (!cv || !metrics || !activeSec) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const target = metrics.mode === 'badge'
      ? (activeSec.id === 'egress' ? Math.max(1.75, dpr) : Math.max(1.25, dpr))
      : Math.max(1.25, dpr);
    const cap = Math.sqrt(MAX_PIXELS / Math.max(1, metrics.cssW * metrics.cssH));
    scale = clamp(Math.min(target, cap), 1, 2);

    bw = Math.max(1, Math.round(metrics.cssW * scale));
    bh = Math.max(1, Math.round(metrics.cssH * scale));
    cv.style.left = `${metrics.left}px`;
    cv.style.top = `${metrics.top}px`;
    cv.style.width = `${metrics.cssW}px`;
    cv.style.height = `${metrics.cssH}px`;
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw;
      cv.height = bh;
    }
    if (backend === 'webgl2' && gl) {
      gl.viewport(0, 0, bw, bh);
    }
  }

  function mount(sec) {
    const info = modeAndHost(sec);
    if (!info) return false;
    if (!ensureBackend(info.mode)) {
      info.host.classList.remove('has-rb-gl');
      return false;
    }

    const hostChanged = activeHost !== info.host;
    if (hostChanged && activeHost) {
      activeHost.classList.remove('has-rb-gl');
    }

    activeSec = sec;
    activeHost = info.host;
    activeMode = info.mode;

    if (cv.parentNode !== activeHost || activeHost.firstChild !== cv) {
      activeHost.insertBefore(cv, activeHost.firstChild);
    }
    activeHost.classList.add('has-rb-gl');
    return true;
  }

  // ---------- Strip geometry accumulator (single draw call per tier) ----------
  function ensureRibCap(needed) {
    if (ribData.length >= needed) return;
    let sz = ribData.length;
    while (sz < needed) sz *= 2;
    const next = new Float32Array(sz);
    next.set(ribData);
    ribData = next;
  }

  function ensureFlareCap(needed) {
    if (flareData.length >= needed) return;
    let sz = flareData.length;
    while (sz < needed) sz *= 2;
    const next = new Float32Array(sz);
    next.set(flareData);
    flareData = next;
  }

  function makeBatch() {
    return {
      vCount: 0,
      fCount: 0,
      hasStrip: false,
      last: [0, 0, 0, 0, 0, 0, 0, 0],
      strips2d: [],
      flares2d: [],
    };
  }

  function pushVert(batch, x, y, v, u, f, depth, notch, crest) {
    ensureRibCap((batch.vCount + 1) * STRIDE);
    const i = batch.vCount * STRIDE;
    ribData[i]     = x;
    ribData[i + 1] = y;
    ribData[i + 2] = v;
    ribData[i + 3] = u;
    ribData[i + 4] = f;
    ribData[i + 5] = depth;
    ribData[i + 6] = notch;
    ribData[i + 7] = crest;
    batch.vCount++;
    batch.last[0] = x; batch.last[1] = y; batch.last[2] = v; batch.last[3] = u;
    batch.last[4] = f; batch.last[5] = depth; batch.last[6] = notch; batch.last[7] = crest;
  }

  function pushStrip(batch, pts, cfg) {
    const n = pts.length;
    if (n < 2) return;
    const {
      halfW, twist, depth = 1, crest = 0,
      notchLeftPx = 0, notchRightPx = 0, minForeshorten = 0.20,
    } = cfg;
    const ox = metrics.left, oy = metrics.top;

    // Cumulative arc length so swallowtail notches stay pixel-proportional at any ribbon length
    const arc = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      arc[i] = arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    const totalLen = arc[n - 1] || 1;

    const L = backend === '2d' ? new Array(n) : null;
    const R = backend === '2d' ? new Array(n) : null;
    const F = backend === '2d' ? new Array(n) : null;
    const C = backend === '2d' ? new Array(n) : null;

    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const sPx = arc[i];
      const pPrev = pts[i > 0 ? i - 1 : i];
      const pNext = pts[i < n - 1 ? i + 1 : i];
      let tx = pNext[0] - pPrev[0];
      let ty = pNext[1] - pPrev[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const nx = -ty, ny = tx;

      const f = typeof twist === 'function' ? twist(u, sPx, totalLen) : twist;
      const cr = typeof crest === 'function' ? crest(u, sPx, totalLen) : crest;
      const baseHW = typeof halfW === 'function' ? halfW(u, sPx, totalLen) : halfW;
      const foreshorten = lerp(minForeshorten + (1 - minForeshorten) * Math.abs(f), 1.0, cr);
      const hw = Math.max(1.4, baseHW * foreshorten);
      const d = typeof depth === 'function' ? depth(u, sPx, totalLen) : depth;

      let notch = 0;
      if (notchLeftPx > 0 && sPx < notchLeftPx) {
        notch = Math.max(notch, clamp(1 - sPx / notchLeftPx));
      }
      if (notchRightPx > 0 && totalLen - sPx < notchRightPx) {
        notch = Math.max(notch, clamp(1 - (totalLen - sPx) / notchRightPx));
      }

      const lx = pts[i][0] - nx * hw - ox;
      const ly = pts[i][1] - ny * hw - oy;
      const rx = pts[i][0] + nx * hw - ox;
      const ry = pts[i][1] + ny * hw - oy;

      if (i === 0 && batch.hasStrip) {
        const p = batch.last;
        pushVert(batch, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]);
        pushVert(batch, lx, ly, -1, u, f, d, notch, cr);
      }
      pushVert(batch, lx, ly, -1, u, f, d, notch, cr);
      pushVert(batch, rx, ry,  1, u, f, d, notch, cr);
      batch.hasStrip = true;

      if (backend === '2d') {
        L[i] = [lx, ly];
        R[i] = [rx, ry];
        F[i] = f;
        C[i] = cr;
      }
    }

    if (backend === '2d') {
      batch.strips2d.push({
        L, R, F, C,
        arc, totalLen,
        notchLeftPx, notchRightPx,
        depth: typeof depth === 'function' ? depth(0.5, totalLen * 0.5, totalLen) : depth,
      });
    }
  }

  function pushFlare(batch, x, y, radius, col, intensity) {
    if (intensity <= 0.01 || radius <= 1) return;
    const cx = x - metrics.left;
    const cy = y - metrics.top;
    if (backend === '2d') {
      batch.flares2d.push({ x: cx, y: cy, r: radius, col, intensity });
      return;
    }
    const base = batch.fCount;
    ensureFlareCap((base + 6) * FLARE_STRIDE);
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 6; k++) {
      const [ux, uy] = corners[k];
      const i = (base + k) * FLARE_STRIDE;
      flareData[i]     = cx + ux * radius;
      flareData[i + 1] = cy + uy * radius;
      flareData[i + 2] = ux;
      flareData[i + 3] = uy;
      flareData[i + 4] = col[0];
      flareData[i + 5] = col[1];
      flareData[i + 6] = col[2];
      flareData[i + 7] = intensity;
    }
    batch.fCount += 6;
  }

  function sampleCubic(p0, p1, p2, p3, steps, uMax = 1) {
    if (uMax <= 0.01) return [];
    const out = new Array(steps + 1);
    for (let i = 0; i <= steps; i++) {
      out[i] = cub(p0, p1, p2, p3, (i / steps) * uMax);
    }
    return out;
  }

  // Builds a single unbroken continuous flowing silk ribbon spanning [xMin, xMax]
  // that smoothly swells behind the text and pinches seamlessly into S-curved swallowtail streamers.
  function emitContinuousBanner(batch, cfg) {
    const {
      xMin, xMax, cx, cy, textHalfW, crestHalfH, streamerHalfW, pinchHalfW,
      steps, unfurl, phi, off,
      leftWave, rightWave, crestWaveAmp, twistGain,
      pinchPx, notchPx, depthFloor,
    } = cfg;
    if (unfurl <= 0.02) return;

    const fullL = cx - xMin;
    const fullR = xMax - cx;
    const curMin = cx - fullL * unfurl;
    const curMax = cx + fullR * unfurl;
    const tL = cx - textHalfW;
    const tR = cx + textHalfW;
    const w1 = Math.sin(phi + off);
    const w2 = Math.sin(phi * 2 + off * 1.4);

    const pts = new Array(steps + 1);
    const crestArr = new Float32Array(steps + 1);
    const halfWArr = new Float32Array(steps + 1);
    const twistArr = new Float32Array(steps + 1);
    const depthArr = new Float32Array(steps + 1);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = lerp(curMin, curMax, u);
      const dx = x - cx;
      const distOut = dx < 0 ? Math.max(0, tL - x) : Math.max(0, x - tR);
      const side = dx < 0 ? -1 : 1;
      const maxDist = Math.max(1, side < 0 ? (tL - curMin) : (curMax - tR));
      const pOut = clamp(distOut / maxDist);

      // Smooth C2 quintic transition: 1.0 across lettering -> 0.0 through pinched satin shoulder into streamers
      const inCrest = 1 - smoother(0, pinchPx * 1.18, distOut);
      crestArr[i] = inCrest;

      // Continuous organic width: gently puffed crest -> pinched waist -> lush fluttering streamer
      const belly = 1 + 0.08 * Math.cos(clamp(dx / Math.max(1, textHalfW), -1, 1) * Math.PI * 0.5);
      const pinchDip = Math.exp(-Math.pow((distOut - pinchPx * 0.92) / Math.max(14, pinchPx * 0.78), 2));
      const endFlare = smoother(0.14, 0.80, pOut);
      let hw = lerp(lerp(pinchHalfW, streamerHalfW, endFlare), crestHalfH * belly, inCrest);
      hw = lerp(hw, Math.min(hw, pinchHalfW * 1.15), pinchDip * (1 - inCrest) * 0.58);
      halfWArr[i] = hw;

      // Organic centerline wave: gentle behind lettering, C2-smooth calligraphic S-wave along wings
      const cWave = Math.sin(phi + off + (dx / Math.max(1, textHalfW)) * 1.65) * crestWaveAmp;
      let wingY = 0;
      if (distOut > 0) {
        const wCfg = side < 0 ? leftWave : rightWave;
        const env = smoother(0, wCfg.envEnd || 0.36, pOut);
        const breeze = (Math.sin(phi + off + wCfg.phase - pOut * 3.1) * wCfg.breeze
                      + Math.sin(phi * 2 + off * 1.2 + pOut * 4.4) * wCfg.breeze * 0.28) * Math.pow(pOut, 1.15);
        wingY = (wCfg.a1 * Math.sin(pOut * Math.PI * wCfg.f1 + wCfg.s1)
               + wCfg.a2 * Math.sin(pOut * Math.PI * wCfg.f2 + wCfg.s2)
               + breeze) * env;
      }
      pts[i] = [x, cy + cWave * inCrest + wingY];

      // Graceful twist: clean flat-lit face over text -> rolling 3D turn through edge-on -> wide open swallowtail tip!
      let tw = 0.96 + 0.04 * Math.cos(u * 4 + w1 * 0.2);
      if (distOut > 0) {
        const angle = (side < 0 ? 1 : -1) * twistGain * smoother(0.06, 0.94, pOut);
        const cAng = Math.cos(angle + (side < 0 ? w1 : -w2) * 0.08);
        tw = lerp(0.95, cAng, smoother(0.04, 0.32, pOut));
      }
      twistArr[i] = tw;
      depthArr[i] = lerp(lerp(depthFloor, 0.98, pOut), 1.0, inCrest);
    }

    pushStrip(batch, pts, {
      halfW: u => halfWArr[Math.round(u * steps)],
      twist: u => twistArr[Math.round(u * steps)],
      depth: u => depthArr[Math.round(u * steps)],
      crest: u => crestArr[Math.round(u * steps)],
      notchLeftPx: notchPx * smooth(0.18, 0.55, unfurl),
      notchRightPx: notchPx * smooth(0.18, 0.55, unfurl),
      minForeshorten: 0.26,
    });
  }

  // Slender, airy, luminous tied gift bow drawn IN FRONT of the ribbon rim
  function emitAiryBow(batch, x, y, opt) {
    const { side = 1, scale: s = 1, reach, lift, loopHalfW, tailReach, tailDrop, phi, off, flip = 1 } = opt;
    if (s <= 0.03) return;
    const w1 = Math.sin(phi + off);
    const w2 = Math.sin(phi * 2 + off * 1.3);

    const drawLoop = (dir, rScale, lScale) => {
      const r = reach * rScale * s;
      const l = lift * lScale * s;
      const sway = w1 * (reach * 0.045) * dir + w2 * (reach * 0.015);
      const p0 = [x + dir * 2 * s, y + 1 * s];
      const p1 = [x + dir * r * 0.28, y - l * 1.24 + sway * 0.4];
      const p2 = [x + dir * r * 1.12, y - l * 1.06 + sway];
      const p3 = [x + dir * r * 0.96, y - l * 0.14 + sway * 0.35];
      const p4 = [x + dir * r * 0.78, y + l * 0.22];
      const p5 = [x + dir * r * 0.30, y + l * 0.18];
      // Rear inner arc: crisp burnished metallic depth (stands out clearly even on bright silver!)
      pushStrip(batch, sampleCubic(p0, p1, p2, p3, 22), {
        halfW: u => lerp(loopHalfW * 0.46, loopHalfW * 0.92, Math.sin(u * Math.PI * 0.72)) * s,
        twist: u => lerp(-0.62, -0.94, Math.sin(u * Math.PI * 0.7)),
        depth: 0.68,
        crest: 0,
        minForeshorten: 0.35,
      });
      // Front sunlit ribbon arc curling cleanly back to knot
      pushStrip(batch, sampleCubic(p3, p4, p5, p0, 22), {
        halfW: u => lerp(loopHalfW * 0.96, loopHalfW * 0.48, Math.pow(u, 0.85)) * s,
        twist: u => lerp(0.94, 0.58, u),
        depth: 0.96,
        crest: 0,
      });
    };
    drawLoop(side, 1.0, 1.0);
    drawLoop(-side, 0.86, 0.88);

    // Graceful slender ribbon tendrils draping off the front knot (clear of lettering)
    if (tailReach > 0) {
      const emitTendril = (dir, lenMul, dropMul, phShift, twEnd) => {
        const rx = tailReach * lenMul * s;
        const dy = tailDrop * dropMul * s;
        const pts = sampleCubic(
          [x + dir * 2 * s, y + 2 * s],
          [x + dir * rx * 0.48, y + dy * 0.14 + w1 * (tailDrop * 0.06)],
          [x + dir * rx * 0.82, y + dy * 0.72 + w2 * (tailDrop * 0.08)],
          [x + dir * rx, y + dy + Math.sin(phi + off + phShift) * (tailDrop * 0.09)],
          22
        );
        pushStrip(batch, pts, {
          halfW: u => lerp(loopHalfW * 0.42, loopHalfW * 0.62, Math.sin(u * Math.PI * 0.76)) * s,
          twist: u => Math.cos(lerp(0.28, twEnd, u) * flip),
          depth: 0.92,
          crest: 0,
          notchRightPx: Math.max(8, tailReach * 0.24) * s,
          minForeshorten: 0.38,
        });
      };
      emitTendril(side, 1.0, 1.0, 0.4, 0.52);
      emitTendril(-side, 0.62, 0.68, 2.0, 2.35);
    }

    // Small tailored satin knot wrap (subtle richer mid-tone so it reads crisply inside the glint & over silver!)
    pushStrip(batch, [
      [x - 1.8 * s, y - loopHalfW * 0.62 * s],
      [x, y + 0.5 * s],
      [x + 1.8 * s, y + loopHalfW * 0.62 * s],
    ], {
      halfW: loopHalfW * 0.56 * s,
      twist: 0.62,
      depth: 0.76,
      crest: 0,
    });
  }

  // ---------- Mode 1: Full-column continuous flowing badge ribbons (#lunch & #egress) ----------
  function buildBadgeTier(batch, item, phi, introP, isSponsor) {
    const { cx, cy, w, h, spanL, spanR, idx, tierKey } = item;
    const pal = PALETTES[tierKey] || PALETTES.gold;
    const off = idx * 2.0943951;
    const isWide = (spanR - spanL) > 460; // GOLD column spans aws + TD + elevate!

    const ribbonP = smooth(0.0, 0.80, introP);
    const bowP = spring((introP - 0.36) / 0.64);
    const flareP = smooth(0.65, 1.0, introP);

    // Tighten crest padding slightly on narrow tiers so tapered twist shoulders + swallowtails read boldly on SILVER & IN-KIND!
    const textHalfW = isWide ? (w * 0.5 + 6) : Math.max(24, w * 0.5 - 6);
    const crestHalfH = h * 0.5 + 4; // plush satin backing behind GOLD / SILVER / IN-KIND

    // 1. Optional slender floating whisper curl on the wide GOLD column (echoing TD reference image!)
    if (isWide && ribbonP > 0.12) {
      const w1 = Math.sin(phi + off);
      const w2 = Math.sin(phi * 2 + off * 1.1);
      const uF = smooth(0.12, 0.96, ribbonP);
      const curlPts = sampleCubic(
        [cx + textHalfW - 8, cy - crestHalfH + 4],
        [cx + textHalfW + 84, cy - crestHalfH - 12 + w1 * 3.5],
        [spanR - 118, cy + 10 + w2 * 4.2],
        [spanR - 36, cy - 11 + w1 * 3.8],
        34,
        uF
      );
      pushStrip(batch, curlPts, {
        halfW: u => lerp(4.2, 6.8, Math.sin(u * Math.PI * 0.78)),
        twist: u => Math.cos(lerp(0.2, 2.75, u) + w2 * 0.08),
        depth: 0.88,
        crest: 0,
        notchRightPx: 14 * uF,
        minForeshorten: 0.30,
      });
    }

    // 2. ONE unbroken continuous metallic silk ribbon spanning ~90–95% of the .tg column width!
    emitContinuousBanner(batch, {
      xMin: spanL,
      xMax: spanR,
      cx,
      cy,
      textHalfW,
      crestHalfH,
      streamerHalfW: isWide ? 11.2 : 9.4,
      pinchHalfW: isWide ? 8.2 : 6.6,
      steps: isWide ? 96 : 64,
      unfurl: ribbonP,
      phi,
      off,
      leftWave: isWide
        ? { a1: -11, f1: 1.5, s1: 0.25, a2: 4.5, f2: 2.5, s2: 0.9, phase: 0.0, breeze: 4.6, envEnd: 0.28 }
        : { a1: -7.5, f1: 1.15, s1: 0.15, a2: 3.6, f2: 2.1, s2: 0.35, phase: 0.0, breeze: 2.6, envEnd: 0.28 },
      rightWave: isWide
        ? { a1: 9.5, f1: 1.5, s1: -0.2, a2: -4.0, f2: 2.4, s2: 0.5, phase: 1.7, breeze: 4.8, envEnd: 0.28 }
        : { a1: 7.0, f1: 1.15, s1: -0.15, a2: -3.2, f2: 2.1, s2: 0.30, phase: 1.6, breeze: 2.6, envEnd: 0.28 },
      crestWaveAmp: 1.6,
      twistGain: isWide ? 2.95 : 2.45, // sleek turn-over gleam opening wide at crisp swallowtail tips on all 3 tiers!
      pinchPx: isWide ? 62 : 18,
      notchPx: isWide ? 22 : 15,
      depthFloor: 0.84,
    });

    // 3. Slender tied mini-bow IN FRONT of the upper outer shoulder (never clipped behind crest!)
    const bs = idx === 1 ? -1 : 1; // GOLD right, SILVER left, IN-KIND right
    const knotX = cx + bs * (w * 0.5 + (isWide ? 4 : -2));
    const knotY = cy - h * 0.5 + 1;
    emitAiryBow(batch, knotX, knotY, {
      side: bs,
      scale: Math.min(1.10, bowP),
      reach: isWide ? 24 : 18,
      lift: isWide ? 16 : 13,
      loopHalfW: isWide ? 5.2 : 4.2,
      tailReach: isWide ? 42 : 20,
      tailDrop: isWide ? 20 : 14,
      phi,
      off,
      flip: bs,
    });

    // 4. Radiant 4-point starburst glint at knot (dialed back ~0.74x so the cross-wrap knot stays crisp inside!)
    const boost = isSponsor ? 1.24 : 1.0;
    const pulse = (0.76 + 0.24 * Math.sin(phi * 2 + off)) * boost;
    pushFlare(batch, knotX, knotY - 1, isWide ? 19 : 15, pal.flare, 0.70 * flareP * pulse);

    if (isWide) {
      const spA = (0.35 + 0.45 * Math.max(0, Math.sin(phi + off + 0.6))) * boost;
      const spB = (0.30 + 0.45 * Math.max(0, Math.sin(phi + off + 2.7))) * boost;
      const spC = (0.28 + 0.42 * Math.max(0, Math.sin(phi * 2 + off + 1.5))) * boost;
      pushFlare(batch, lerp(spanL, cx - textHalfW, 0.46), cy - 9, 14, pal.spec, 0.64 * flareP * spA);
      pushFlare(batch, lerp(cx + textHalfW, spanR, 0.54), cy + 6, 13, pal.flare, 0.58 * flareP * spB);
      pushFlare(batch, cx - textHalfW * 0.72, cy - crestHalfH * 0.55, 11, pal.spec, 0.50 * flareP * spC);
    } else {
      const sp = (0.30 + 0.40 * Math.max(0, Math.sin(phi + off + 1.8))) * boost;
      pushFlare(batch, cx - bs * (w * 0.36), cy - crestHalfH * 0.52, 12, pal.spec, 0.54 * flareP * sp);
    }
  }

  // ---------- Mode 2: Hero continuous couture silk sash + slender bow (#elevate, #verve, #td) ----------
  function buildHeroTier(batch, item, tSec, phi, introP, isSponsor) {
    const { cx, cy, w, h, tierKey } = item;
    const pal = PALETTES[tierKey] || PALETTES.gold;
    const ribbonP = introP < 1 ? smooth(0.0, 0.95, tSec) : 1;
    const bowP = introP < 1 ? spring((tSec - 0.38) / 1.05) : 1;
    const flareP = introP < 1 ? smooth(0.68, 1.42, tSec) : 1;

    const w1 = Math.sin(phi);
    const w2 = Math.sin(phi * 2 + 0.9);
    const textHalfW = w * 0.5 + 32;
    const crestHalfH = h * 0.5 + 11;
    const wingReach = 322; // sleek sweeping streamers extending generously left & right
    const bowY = cy - crestHalfH + 6;

    // 1. Gracefully arching S-wave silk tails curving outward & softly down around the top shoulders (clear of lettering!)
    if (ribbonP > 0.16) {
      const uF = smooth(0.16, 1.0, ribbonP);
      const emitWhisper = (side, archY, dropY, reach, ph) => {
        const pts = sampleCubic(
          [cx + side * 10, bowY + 2],
          [cx + side * 108, bowY - archY + w1 * 4],
          [cx + side * (textHalfW + 84), bowY + 6 + w2 * 6],
          [cx + side * (textHalfW + reach), bowY + dropY + Math.sin(phi + ph) * 8],
          36,
          uF
        );
        pushStrip(batch, pts, {
          halfW: u => lerp(7.8, 12.6, Math.sin(u * Math.PI * 0.74)),
          twist: u => Math.cos(lerp(0.22, side > 0 ? 2.86 : -2.86, u) + w1 * 0.08),
          depth: 0.88,
          crest: 0,
          notchRightPx: 28 * uF,
          minForeshorten: 0.32,
        });
      };
      emitWhisper(-1, 46, 68, 174, 0.7);
      emitWhisper( 1, 52, 82, 188, 2.2);
    }

    // 2. ONE unbroken continuous couture silk ribbon flowing end-to-end (C2-smooth calligraphic shoulders!)
    emitContinuousBanner(batch, {
      xMin: cx - textHalfW - wingReach,
      xMax: cx + textHalfW + wingReach,
      cx,
      cy,
      textHalfW,
      crestHalfH,
      streamerHalfW: 28,
      pinchHalfW: 20,
      steps: 132,
      unfurl: ribbonP,
      phi,
      off: 0,
      leftWave:  { a1: -8, f1: 0.90, s1: 0.0, a2: 92, f2: 0.52, s2: -0.18, phase: 0.0, breeze: 9.5, envEnd: 0.42 },
      rightWave: { a1: -6, f1: 0.90, s1: 0.0, a2: 102, f2: 0.52, s2: -0.18, phase: 1.8, breeze: 10.0, envEnd: 0.42 },
      crestWaveAmp: 2.6,
      twistGain: 3.0, // smooth sculptural turnover revealing antique burnished reverse before broad swallowtail!
      pinchPx: 148,
      notchPx: 62,
      depthFloor: 0.86,
    });

    // 3. Slender, airy, luminous twin-loop gift bow IN FRONT of upper sash rim
    emitAiryBow(batch, cx, bowY, {
      side: 1,
      scale: Math.min(1.12, bowP),
      reach: 162,
      lift: 80,
      loopHalfW: 19,
      tailReach: 126,
      tailDrop: 52, // drapes delicately along the upper rim corners clear of GOLD SPONSOR / SILVER SPONSOR!
      phi,
      off: 0.25,
      flip: 1,
    });

    // 4. Hero knot 4-point starburst glint (dialed back ~0.75x so the woven knot wrap reads crisply!) + 3 sparkles
    const boost = isSponsor ? 1.22 : 1.0;
    pushFlare(batch, cx, bowY - 4, 38, pal.flare, 0.74 * flareP * (0.80 + 0.20 * Math.sin(phi * 2)) * boost);
    pushFlare(batch, cx - 122, bowY - 44 + w1 * 4, 22, pal.spec, 0.62 * flareP * (0.45 + 0.55 * Math.max(0, Math.sin(phi + 0.8))) * boost);
    pushFlare(batch, cx - textHalfW - 165, cy + 16, 20, pal.flare, 0.58 * flareP * (0.40 + 0.60 * Math.max(0, Math.sin(phi + 2.1))) * boost);
    pushFlare(batch, cx + textHalfW + 178, cy + 36, 22, pal.spec, 0.60 * flareP * (0.42 + 0.58 * Math.max(0, Math.sin(phi * 2 + 1.4))) * boost);
  }

  // ---------- WebGL2 draw ----------
  function drawBatchGL(batch, pal, uPhase, isSponsor) {
    if (!batch.vCount && !batch.fCount) return;

    gl.enable(gl.BLEND);
    if (batch.vCount > 0) {
      const pr = P.rib;
      gl.useProgram(pr.p);
      gl.bindVertexArray(buf.rib.v);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.rib.b);
      gl.bufferData(gl.ARRAY_BUFFER, ribData.subarray(0, batch.vCount * STRIDE), gl.DYNAMIC_DRAW);

      gl.uniform2f(pr.u.uRes, metrics.cssW, metrics.cssH);
      gl.uniform3fv(pr.u.uDeep, pal.deep);
      gl.uniform3fv(pr.u.uMid, pal.mid);
      gl.uniform3fv(pr.u.uLit, pal.lit);
      gl.uniform3fv(pr.u.uSpec, pal.spec);
      gl.uniform3fv(pr.u.uSelv, pal.selv);
      gl.uniform1f(pr.u.uPhase, uPhase);
      gl.uniform1f(pr.u.uCrestBias, pal.crestBias);
      gl.uniform1f(pr.u.uSheenBoost, isSponsor ? 1.30 : 1.0);
      gl.uniform1f(pr.u.uAlpha, 1.0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Pass 1: soft downward contact shadow
      gl.uniform1f(pr.u.uShadow, 1.0);
      gl.uniform2f(pr.u.uOffset, metrics.mode === 'hero' ? 4.5 : 2.5, metrics.mode === 'hero' ? 12.0 : 6.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, batch.vCount);

      // Pass 2: liquid metallic silk body
      gl.uniform1f(pr.u.uShadow, 0.0);
      gl.uniform2f(pr.u.uOffset, 0.0, 0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, batch.vCount);
    }

    // Pass 3: additive 4-point starburst flares
    if (batch.fCount > 0) {
      const pf = P.flare;
      gl.useProgram(pf.p);
      gl.bindVertexArray(buf.flare.v);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.flare.b);
      gl.bufferData(gl.ARRAY_BUFFER, flareData.subarray(0, batch.fCount * FLARE_STRIDE), gl.DYNAMIC_DRAW);
      gl.uniform2f(pf.u.uRes, metrics.cssW, metrics.cssH);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, batch.fCount);
    }
  }

  // ---------- Canvas 2D fallback (full continuous banner + left/right concave V-notches) ----------
  function findArcIndex(arc, targetS) {
    let lo = 0, hi = arc.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (arc[m] < targetS) lo = m; else hi = m;
    }
    return lo;
  }

  function drawStripPath2D(ctx, s, ox, oy) {
    const n = s.L.length;
    ctx.beginPath();
    ctx.moveTo(s.L[0][0] + ox, s.L[0][1] + oy);
    for (let i = 1; i < n; i++) ctx.lineTo(s.L[i][0] + ox, s.L[i][1] + oy);
    if (s.notchRightPx > 0 && n > 2) {
      const ri = clamp(findArcIndex(s.arc, s.totalLen - s.notchRightPx), 1, n - 2);
      ctx.lineTo((s.L[ri][0] + s.R[ri][0]) * 0.5 + ox, (s.L[ri][1] + s.R[ri][1]) * 0.5 + oy);
    }
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(s.R[i][0] + ox, s.R[i][1] + oy);
    if (s.notchLeftPx > 0 && n > 2) {
      const li = clamp(findArcIndex(s.arc, s.notchLeftPx), 1, n - 2);
      ctx.lineTo((s.L[li][0] + s.R[li][0]) * 0.5 + ox, (s.L[li][1] + s.R[li][1]) * 0.5 + oy);
    }
    ctx.closePath();
  }

  function drawBatch2D(batch, pal, uPhase, isSponsor) {
    const ctx = ctx2d;
    ctx.save();
    ctx.scale(scale, scale);

    const sx = metrics.mode === 'hero' ? 4.5 : 2.5;
    const sy = metrics.mode === 'hero' ? 12 : 6;

    // Pass 1: contact shadows
    ctx.fillStyle = 'rgba(10,1,26,0.26)';
    for (const s of batch.strips2d) {
      drawStripPath2D(ctx, s, sx, sy);
      ctx.fill();
    }

    // Pass 2: smooth metallic gradients + travelling sheen + selvedge rim
    for (const s of batch.strips2d) {
      const n = s.L.length;
      const mid = (n - 1) >> 1;
      const avgF = s.F[mid] || 1;
      const isBack = avgF < 0;
      const isCrest = (s.C[mid] || 0) > 0.5;

      drawStripPath2D(ctx, s, 0, 0);
      const gr = ctx.createLinearGradient(s.L[mid][0], s.L[mid][1], s.R[mid][0], s.R[mid][1]);
      if (isCrest) {
        gr.addColorStop(0.0, pal.hex[1]);
        gr.addColorStop(0.30, pal.hex[3]);
        gr.addColorStop(0.58, pal.hex[2]);
        gr.addColorStop(1.0, pal.hex[1]);
      } else if (isBack) {
        gr.addColorStop(0.0, pal.hex[0]);
        gr.addColorStop(0.5, pal.hex[1]);
        gr.addColorStop(1.0, pal.hex[0]);
      } else {
        gr.addColorStop(0.0, pal.hex[1]);
        gr.addColorStop(0.32, pal.hex[2]);
        gr.addColorStop(0.50, pal.hex[3]);
        gr.addColorStop(0.76, pal.hex[2]);
        gr.addColorStop(1.0, pal.hex[1]);
      }
      ctx.globalAlpha = lerp(0.78, 1.0, s.depth);
      ctx.fillStyle = gr;
      ctx.fill();

      if (!isBack) {
        const bx = lerp(-160, metrics.cssW + 160, uPhase);
        const sg = ctx.createLinearGradient(bx - 130, 0, bx + 130, 0);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(0.5, `rgba(255,252,240,${isSponsor ? 0.36 : 0.25})`);
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.fill();
      }

      ctx.globalAlpha = isBack ? 0.24 : 0.42;
      ctx.strokeStyle = pal.hex[4];
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Pass 3: additive 4-point starburst flares
    ctx.globalCompositeOperation = 'lighter';
    for (const fl of batch.flares2d) {
      if (fl.intensity <= 0.01) continue;
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.globalAlpha = clamp(fl.intensity);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, fl.r);
      rg.addColorStop(0, 'rgba(255,253,245,0.95)');
      rg.addColorStop(0.22, rgbStr(fl.col, 0.55));
      rg.addColorStop(1, rgbStr(fl.col, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, fl.r, 0, TAU);
      ctx.fill();

      const r1 = fl.r * 0.96, r2 = fl.r * 0.13;
      ctx.fillStyle = 'rgba(255,254,248,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, -r1); ctx.lineTo(r2, -r2);
      ctx.lineTo(r1, 0); ctx.lineTo(r2, r2);
      ctx.lineTo(0, r1); ctx.lineTo(-r2, r2);
      ctx.lineTo(-r1, 0); ctx.lineTo(-r2, -r2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- Frame orchestration ----------
  function renderFrame(tSec, opts) {
    if (!metrics || backend === 'none') return;
    const isReduced = Boolean((opts && opts.staticOnly) || calmMQ.matches);
    const hasPhi = opts && typeof opts.phi === 'number';
    const phi = isReduced ? REDUCED_PHI : (hasPhi ? opts.phi : tSec * 1.15);
    const introP = isReduced ? 1 : (opts && typeof opts.introP === 'number' ? clamp(opts.introP) : clamp(tSec / 1.45));
    const isSponsor = Boolean(opts && opts.isSponsor);
    const uPhase = ((phi / TAU) % 1 + 1) % 1;

    lastState = { tSec, phi, introP, isSponsor, staticOnly: isReduced };

    if (backend === 'webgl2' && gl) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else if (backend === '2d' && ctx2d) {
      ctx2d.clearRect(0, 0, bw, bh);
    }

    for (const item of metrics.items) {
      const pal = PALETTES[item.tierKey] || PALETTES.gold;
      const batch = makeBatch();
      if (metrics.mode === 'badge') {
        buildBadgeTier(batch, item, phi, introP, isSponsor);
      } else {
        buildHeroTier(batch, item, isReduced ? REDUCED_T : tSec, phi, introP, isSponsor);
      }
      if (backend === 'webgl2' && gl) {
        drawBatchGL(batch, pal, uPhase, isSponsor);
      } else if (backend === '2d' && ctx2d) {
        drawBatch2D(batch, pal, uPhase, isSponsor);
      }
    }
  }

  function renderCurrent() {
    renderFrame(lastState.tSec, lastState);
  }

  function cancelLoops() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (retryRaf) { cancelAnimationFrame(retryRaf); retryRaf = 0; }
  }

  function tick(now) {
    if (!playing || !activeSec || document.hidden || calmMQ.matches) {
      raf = 0;
      if (document.hidden && playing) hiddenPaused = true;
      return;
    }
    const tSec = Math.max(0, (now - tStart) * 0.001);
    renderFrame(tSec, { isSponsor: false, staticOnly: false });
    raf = requestAnimationFrame(tick);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (raf) { cancelAnimationFrame(raf); raf = 0; if (playing) hiddenPaused = true; }
      } else if (hiddenPaused && playing && activeSec && !calmMQ.matches) {
        hiddenPaused = false;
        tStart = performance.now() - lastState.tSec * 1000;
        raf = requestAnimationFrame(tick);
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      if (!activeSec || !activeHost) return;
      const next = measureHost(activeSec, activeMode, activeHost);
      if (!next) return;
      metrics = next;
      sizeCanvas();
      renderCurrent();
    });
  }

  // ---------- Public API ----------
  function startPlayMeasured() {
    sizeCanvas();
    if (calmMQ.matches) {
      playing = false;
      renderFrame(REDUCED_T, { phi: REDUCED_PHI, introP: 1, staticOnly: true });
      return;
    }
    tStart = performance.now();
    renderFrame(0, { isSponsor: false, staticOnly: false });
    raf = requestAnimationFrame(tick);
  }

  function retryMeasure() {
    retryRaf = 0;
    if (!playing || !activeSec || !activeHost) return;
    const next = measureHost(activeSec, activeMode, activeHost);
    if (next) {
      metrics = next;
      startPlayMeasured();
      return;
    }
    if (retryCount++ < 30 && (!activeSec.classList || activeSec.classList.contains('on'))) {
      retryRaf = requestAnimationFrame(retryMeasure);
    } else {
      playing = false;
    }
  }

  function play(sectionEl) {
    if (!sectionEl) return;
    cancelLoops();
    playing = false;
    hiddenPaused = false;
    retryCount = 0;
    if (!mount(sectionEl)) return;
    metrics = measureHost(activeSec, activeMode, activeHost);
    playing = true;
    if (!metrics) {
      // Slide may be temporarily hidden during a chapter intro; retry until layout is nonzero.
      retryRaf = requestAnimationFrame(retryMeasure);
      return;
    }
    startPlayMeasured();
  }

  function stop(sectionEl) {
    if (sectionEl && activeSec && sectionEl !== activeSec) return;
    cancelLoops();
    playing = false;
    hiddenPaused = false;
  }

  function syncEgress(sectionEl, opts = {}) {
    if (!sectionEl) return;
    cancelLoops();
    playing = false;
    hiddenPaused = false;
    const isNew = activeSec !== sectionEl;
    if (!mount(sectionEl)) return;
    if (isNew || !metrics || (activeHost.offsetWidth && (activeHost.offsetWidth !== metrics.hostW || activeHost.offsetHeight !== metrics.hostH))) {
      const next = measureHost(activeSec, activeMode, activeHost);
      if (!next) return;
      metrics = next;
      sizeCanvas();
    }
    const phi = typeof opts.phi === 'number' ? opts.phi : 0;
    const introP = typeof opts.introP === 'number' ? clamp(opts.introP) : 1;
    const isSponsor = Boolean(opts.isSponsor);
    const staticOnly = Boolean(opts.staticOnly || calmMQ.matches);
    renderFrame(REDUCED_T, { phi, introP, isSponsor, staticOnly });
  }

  function measure(sectionEl) {
    const target = sectionEl || activeSec;
    if (!target) return;
    if (!mount(target)) return;
    const next = measureHost(activeSec, activeMode, activeHost);
    if (!next) return;
    metrics = next;
    sizeCanvas();
    renderCurrent();
  }

  function seek(sectionEl, tSec = 0, opts = {}) {
    if (!sectionEl) return;
    cancelLoops();
    playing = false;
    hiddenPaused = false;
    if (!mount(sectionEl)) return;
    const next = measureHost(activeSec, activeMode, activeHost);
    if (!next) return;
    metrics = next;
    sizeCanvas();
    renderFrame(Math.max(0, Number(tSec) || 0), opts);
  }

  function status() {
    return {
      backend,
      mode: activeMode,
      activeId: activeSec ? activeSec.id : null,
      dpr: scale,
      w: bw,
      h: bh,
    };
  }

  return { play, stop, syncEgress, measure, seek, status };
})();
