// Wood you can stir.
//
// A stable-fluids simulation (velocity, vorticity confinement, pressure projection) carries
// the wood itself: every pixel remembers which point of the original board it holds, so
// what the pointer mixes stays mixed, and the result is still wood, only bent, folded and
// curled. A click spins a vortex that grows a knot. Slowly, the board relaxes back.
// The grain is procedural (no image), drawn crisp in two tones.

/* ------------------------------------------------------------------ shaders */

const VERT = `#version 300 es
precision highp float;
in vec2 aPos;
uniform vec2 uTexel;
out vec2 vUv, vL, vR, vT, vB;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vL = vUv - vec2(uTexel.x, 0.0); vR = vUv + vec2(uTexel.x, 0.0);
  vT = vUv + vec2(0.0, uTexel.y); vB = vUv - vec2(0.0, uTexel.y);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
`;

// Gradient noise on an integer hash (pcg2d): no sin() artefacts at large coordinates
const NOISE = `
uvec2 pcg2d(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  return v;
}
vec2 grad(vec2 i) {
  uvec2 h = pcg2d(uvec2(ivec2(i)));
  float a = float(h.x & 65535u) * (6.2831853 / 65536.0);
  return vec2(cos(a), sin(a));
}
float gnoise(vec2 p) {                       // about -0.7..0.7
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(grad(i), f), dot(grad(i + vec2(1, 0)), f - vec2(1, 0)), u.x),
             mix(dot(grad(i + vec2(0, 1)), f - vec2(0, 1)), dot(grad(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * gnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s;
}
`;

const SHADERS = {
  // The wood breathes: a slow, divergence-free current from a moving stream function
  ambient: HEAD + NOISE + `
uniform sampler2D uVelocity;
uniform float uTime, uDt, uAmp, uAspect;
float psi(vec2 p) { return gnoise(p) + 0.5 * gnoise(p * 2.1 + 5.0); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) * 1.8 + vec2(uTime * 0.03, uTime * 0.05);
  const float e = 0.02;
  vec2 curl = vec2(psi(p + vec2(0, e)) - psi(p - vec2(0, e)), psi(p - vec2(e, 0)) - psi(p + vec2(e, 0))) / (2.0 * e);
  o = vec4(texture(uVelocity, vUv).xy + curl * uAmp * uDt, 0.0, 1.0);
}`,

  // A push along the stroke (xy) and a spin (z) around the point
  splat: HEAD + `
uniform sampler2D uTarget;
uniform vec2 uPoint;
uniform vec3 uForce;
uniform float uAspect, uRadius;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  float g = exp(-dot(p, p) / uRadius);
  vec2 spin = vec2(-p.y, p.x) * inversesqrt(uRadius) * uForce.z;
  o = vec4(texture(uTarget, vUv).xy + g * (uForce.xy + spin), 0.0, 1.0);
}`,

  curl: HEAD + `
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).y, R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x, B = texture(uVelocity, vB).x;
  o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`,

  vorticity: HEAD + `
uniform sampler2D uVelocity, uCurl;
uniform float uCurlAmount, uDt;
void main() {
  float L = texture(uCurl, vL).x, R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x, B = texture(uCurl, vB).x, C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 1e-4;
  force *= uCurlAmount * C;
  force.y *= -1.0;
  vec2 v = texture(uVelocity, vUv).xy + force * uDt;
  o = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`,

  divergence: HEAD + `
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).x, R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y, B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`,

  scale: HEAD + `
uniform sampler2D uTexture;
uniform float uValue;
void main() { o = uValue * texture(uTexture, vUv); }`,

  pressure: HEAD + `
uniform sampler2D uPressure, uDivergence;
void main() {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  o = vec4((L + R + B + T - texture(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}`,

  gradient: HEAD + `
uniform sampler2D uPressure, uVelocity;
void main() {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  o = vec4(texture(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0);
}`,

  advect: HEAD + `
uniform sampler2D uVelocity, uSource;
uniform vec2 uSimTexel;
uniform float uDt, uDissipation;
void main() {
  vec2 back = vUv - uDt * texture(uVelocity, vUv).xy * uSimTexel;
  o = texture(uSource, back) / (1.0 + uDissipation * uDt);
}`,

  // Which point of the board each pixel holds, stored as an offset from where it started
  // Where the board is stretched past recognition it heals faster, so it never turns to mush
  carry: HEAD + `
uniform sampler2D uVelocity, uOffset;
uniform vec2 uSimTexel, uSize, uTexel;
uniform float uDt, uRelax, uHeal;
void main() {
  vec2 back = vUv - uDt * texture(uVelocity, vUv).xy * uSimTexel;
  vec2 d = texture(uOffset, back).xy + (back - vUv) * uSize;
  vec2 gx = (texture(uOffset, vR).xy - texture(uOffset, vL).xy) / (2.0 * uTexel.x * uSize.x);
  vec2 gy = (texture(uOffset, vT).xy - texture(uOffset, vB).xy) / (2.0 * uTexel.y * uSize.y);
  float stretch = length(gx) + length(gy);
  // Torn places are smoothed toward their neighbours (no new edges), everything relaxes slowly
  vec2 avg = 0.25 * (texture(uOffset, vL).xy + texture(uOffset, vR).xy + texture(uOffset, vT).xy + texture(uOffset, vB).xy);
  d = mix(d, avg, clamp(uHeal * smoothstep(1.5, 5.0, stretch), 0.0, 0.5));
  o = vec4(d * exp(-uDt * uRelax), 0.0, 1.0);
}`,

  // The board: fibres lean and wander; streaks are thin across them and long along them
  grain: HEAD + NOISE + `
uniform sampler2D uOffset;
uniform vec2 uSize;
uniform float uSeed;
void main() {
  vec2 m = vUv * uSize + texture(uOffset, vUv).xy;
  vec2 q = m + uSeed * vec2(13.1, 7.7);
  float f1 = fbm(q * vec2(0.75, 0.42));
  float f2 = fbm(q * vec2(1.8, 1.0) + 4.0);
  float w = q.x + 0.36 * q.y + 0.75 * f1 + 0.1 * f2;    // across the fibres
  float s = q.y + 0.3 * f1;                              // along them
  float n1 = gnoise(vec2(w * 54.0, s * 1.6));
  float n2 = gnoise(vec2(w * 112.0 + 3.7, s * 2.8 + 1.3));
  float n3 = gnoise(vec2(w * 180.0 + 9.1, s * 4.0 + 4.2));
  float band = gnoise(vec2(w * 6.0 + 2.0, s * 0.6));
  float v = 0.62 * n1 + 0.24 * n2 + 0.07 * n3 + 0.32 * band;
  float fw = fwidth(v) * 0.7 + 1e-4;
  float cream = smoothstep(0.1 - fw, 0.1 + fw, v);
  float vein = smoothstep(-0.26, -0.46, v);
  float h = smoothstep(-0.22, 0.3, v);
  o = vec4(cream, vein, h, band * 0.6 + 0.5);
}`,

  // Colour, a little relief from a fixed light (no shine) and a little film grain
  composite: HEAD + `
uniform sampler2D uGrain;
uniform vec3 uBrown, uBrownAlt, uVein, uCream, uCreamAlt;
void main() {
  vec4 g = texture(uGrain, vUv);
  float hL = texture(uGrain, vL).z, hR = texture(uGrain, vR).z;
  float hT = texture(uGrain, vT).z, hB = texture(uGrain, vB).z;
  vec3 brown = mix(uBrown, uBrownAlt, smoothstep(0.35, 0.8, g.w));
  brown = mix(brown, uVein, g.y * 0.6);
  vec3 cream = mix(uCream, uCreamAlt, smoothstep(0.55, 0.15, g.w) * 0.75);
  vec3 col = mix(brown, cream, g.x);

  vec3 N = normalize(vec3((hL - hR) * 1.1, (hB - hT) * 1.1, 1.0));
  col *= 0.95 + 0.08 * max(dot(N, normalize(vec3(-0.35, 0.45, 1.0))), 0.0);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(col + (n - 0.5) / 255.0, 1.0);
}`,
};

/* ------------------------------------------------------------------ helpers */

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const PALETTE = {
  brown: '#8c4414', brownAlt: '#7c3910', vein: '#5c260a',
  cream: '#fbe3b3', creamAlt: '#f1cd90',
};

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function makeProgram(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, vert);
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

/* ------------------------------------------------------------------ Wood */

class Wood {
  constructor(canvas, { seed = 0 } = {}) {
    this.canvas = canvas;
    this.seed = seed;
    this.t = 0;
    this.running = false;
    this.quality = 1;
    this.frameTimes = [];
    this.splats = [];
    this.strokes = [];            // scripted pointer paths
    this.pointer = null;          // last pointer position in css px, inside the canvas

    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false });
    this.gl = gl;
    if (!gl) { canvas.style.background = PALETTE.brown; return; }
    // Half-float targets for the fluid; without them the board is drawn, but cannot be stirred
    this.fluid = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');

    const vert = compile(gl, gl.VERTEX_SHADER, VERT);
    this.programs = {};
    for (const [name, src] of Object.entries(SHADERS)) this.programs[name] = makeProgram(gl, vert, src);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    addEventListener('pointermove', (e) => this.onMove(e), { passive: true });
    addEventListener('pointerdown', (e) => this.onDown(e), { passive: true });
  }

  /* ---------- targets ---------- */

  target(w, h, internal, format, type) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return {
      tex, fbo, w, h, ok, texel: [1 / w, 1 / h],
      bind(unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); return unit; },
      free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); },
    };
  }

  pair(w, h, internal, format, type) {
    let a = this.target(w, h, internal, format, type), b = this.target(w, h, internal, format, type);
    return {
      w, h, texel: a.texel, ok: a.ok && b.ok,
      get read() { return a; }, get write() { return b; },
      swap() { [a, b] = [b, a]; },
      free() { a.free(); b.free(); },
    };
  }

  resize() {
    const gl = this.gl;
    if (!gl) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.quality;
    const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
    this.css = [w, h];
    this.aspect = w / h;
    this.size = [w / Wood.UNIT, h / Wood.UNIT];
    this.canvas.width = cw;
    this.canvas.height = ch;

    if (this.grain) this.grain.free();
    this.grain = this.target(cw, ch, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);

    // The fluid's grid: one cell per ~7 css px; the carried board: one per ~2.5 px
    const sim = [Math.min(360, Math.ceil(w / 7)), Math.min(360, Math.ceil(h / 7))];
    const off = [Math.min(1024, Math.ceil(w / 2.5)), Math.min(1024, Math.ceil(h / 2.5))];
    this.cellPx = h / sim[1];
    if (this.fluid) {
      const same = this.vel && this.vel.w === sim[0] && this.vel.h === sim[1];
      if (!same) {
        for (const k of ['vel', 'pres', 'offset', 'curl', 'div']) if (this[k]) this[k].free();
        this.vel = this.pair(sim[0], sim[1], gl.RG16F, gl.RG, gl.HALF_FLOAT);
        this.pres = this.pair(sim[0], sim[1], gl.R16F, gl.RED, gl.HALF_FLOAT);
        this.curl = this.target(sim[0], sim[1], gl.R16F, gl.RED, gl.HALF_FLOAT);
        this.div = this.target(sim[0], sim[1], gl.R16F, gl.RED, gl.HALF_FLOAT);
        this.offset = this.pair(off[0], off[1], gl.RG16F, gl.RG, gl.HALF_FLOAT);
        if (!this.vel.ok || !this.offset.ok) this.fluid = false;
      }
    }
    if (!this.fluid && !this.still) this.still = this.target(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    this.render();
  }

  /* ---------- input ---------- */

  local(e) {
    const r = this.canvas.getBoundingClientRect();
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const inside = !!hit && this.canvas.parentElement.contains(hit);
    return { x: e.clientX - r.left, y: e.clientY - r.top, inside };
  }

  onMove(e) {
    const p = this.local(e);
    if (!p.inside) { this.pointer = null; return; }
    const now = e.timeStamp || performance.now();
    if (this.pointer) this.stroke(this.pointer, [p.x, p.y], (now - this.pointerTime) / 1000, e.buttons ? 1.8 : 1);
    this.pointer = [p.x, p.y];
    this.pointerTime = now;
  }

  onDown(e) {
    const p = this.local(e);
    if (p.inside) this.knot(p.x, p.y);
  }

  // A pointer movement from a to b (css px) over `secs`: pushes the liquid at the pointer's
  // speed, with splats along the way so a fast stroke stays one stroke
  stroke(a, b, secs, gain = 1) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    const t = Math.min(0.1, Math.max(1 / 240, secs || 1 / 60));
    const radius = Wood.BRUSH;
    const steps = Math.min(16, Math.ceil(len / (radius * 0.5)));
    // Overlapping splats add up; scale each so the sum matches the pointer's speed
    const share = Math.min(1, len / steps / (radius * 1.77));
    for (let i = 1; i <= steps; i++) {
      this.splats.push({
        x: a[0] + (dx * i) / steps, y: a[1] + (dy * i) / steps,
        vx: (dx / t) * share * gain, vy: (-dy / t) * share * gain, spin: 0, radius,
      });
    }
  }

  // A vortex: the fibres wind around it, like a knot
  knot(x, y) {
    const spin = (Math.random() < 0.5 ? -1 : 1) * (150 + Math.random() * 60);
    this.splats.push({ x, y, vx: 0, vy: 0, spin, radius: Wood.BRUSH * 1.2 });
  }

  // Scrolling drags the liquid a little, as if it lagged behind the page
  nudge(dy) {
    if (!this.running || !this.fluid || Math.abs(dy) < 1) return;
    const [w, h] = this.css;
    for (let i = 0; i < 3; i++) {
      this.splats.push({
        x: w * (0.2 + 0.3 * i + (Math.random() - 0.5) * 0.15), y: h * (0.3 + Math.random() * 0.4),
        vx: (Math.random() - 0.5) * Math.abs(dy) * 2, vy: Math.max(-400, Math.min(400, dy * 3)), spin: 0, radius: 120,
      });
    }
  }

  // A scripted gesture: points in 0..1 of the canvas (y down), drawn over `ms`
  gesture(points, ms = 1400) {
    this.strokes.push({ points, ms, start: performance.now(), last: null });
  }

  playGestures(now) {
    this.strokes = this.strokes.filter((s) => {
      const t = Math.min(1, Math.max(0, (now - s.start) / s.ms));
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const f = e * (s.points.length - 1);
      const i = Math.min(s.points.length - 2, Math.floor(f));
      const k = f - i;
      const [ax, ay] = s.points[i], [bx, by] = s.points[i + 1];
      const p = [(ax + (bx - ax) * k) * this.css[0], (ay + (by - ay) * k) * this.css[1]];
      if (s.last) this.stroke(s.last, p, (now - s.lastTime) / 1000, 1);
      s.last = p;
      s.lastTime = now;
      return t < 1;
    });
  }

  /* ---------- drawing ---------- */

  use(name, texel = [0, 0]) {
    const prog = this.programs[name];
    this.gl.useProgram(prog.p);
    if (prog.u.uTexel) this.gl.uniform2f(prog.u.uTexel, ...texel);
    return prog.u;
  }

  blit(target) {
    const gl = this.gl;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  simulate(dt) {
    const gl = this.gl, vel = this.vel, pres = this.pres;
    let u;

    u = this.use('ambient');
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    gl.uniform1f(u.uTime, this.t + this.seed * 40);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1f(u.uAmp, Wood.AMBIENT);
    gl.uniform1f(u.uAspect, this.aspect);
    this.blit(vel.write); vel.swap();

    for (const s of this.splats) {
      // Velocity in css px per second to cells per second
      const k = Wood.FORCE / this.cellPx;
      u = this.use('splat');
      gl.uniform1i(u.uTarget, vel.read.bind(0));
      gl.uniform2f(u.uPoint, s.x / this.css[0], 1 - s.y / this.css[1]);
      gl.uniform3f(u.uForce, s.vx * k, s.vy * k, s.spin);
      gl.uniform1f(u.uAspect, this.aspect);
      gl.uniform1f(u.uRadius, Math.pow(s.radius / this.css[1], 2));
      this.blit(vel.write); vel.swap();
    }
    this.splats.length = 0;

    u = this.use('curl', vel.texel);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    this.blit(this.curl);

    u = this.use('vorticity', vel.texel);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    gl.uniform1i(u.uCurl, this.curl.bind(1));
    gl.uniform1f(u.uCurlAmount, Wood.CURL);
    gl.uniform1f(u.uDt, dt);
    this.blit(vel.write); vel.swap();

    u = this.use('divergence', vel.texel);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    this.blit(this.div);

    u = this.use('scale');
    gl.uniform1i(u.uTexture, pres.read.bind(0));
    gl.uniform1f(u.uValue, 0.8);
    this.blit(pres.write); pres.swap();

    u = this.use('pressure', vel.texel);
    gl.uniform1i(u.uDivergence, this.div.bind(0));
    for (let i = 0; i < 20; i++) {
      gl.uniform1i(u.uPressure, pres.read.bind(1));
      this.blit(pres.write); pres.swap();
    }

    u = this.use('gradient', vel.texel);
    gl.uniform1i(u.uPressure, pres.read.bind(0));
    gl.uniform1i(u.uVelocity, vel.read.bind(1));
    this.blit(vel.write); vel.swap();

    u = this.use('advect');
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    gl.uniform1i(u.uSource, vel.read.bind(0));
    gl.uniform2f(u.uSimTexel, ...vel.texel);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1f(u.uDissipation, Wood.VISCOSITY);
    this.blit(vel.write); vel.swap();

    u = this.use('carry', this.offset.texel);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    gl.uniform1i(u.uOffset, this.offset.read.bind(1));
    gl.uniform2f(u.uSimTexel, ...vel.texel);
    gl.uniform2f(u.uSize, ...this.size);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1f(u.uRelax, Wood.RELAX);
    gl.uniform1f(u.uHeal, Wood.HEAL);
    this.blit(this.offset.write); this.offset.swap();
  }

  render() {
    const gl = this.gl;
    if (!gl || !this.grain) return;
    let u = this.use('grain');
    gl.uniform1i(u.uOffset, (this.fluid ? this.offset.read : this.still).bind(0));
    gl.uniform2f(u.uSize, ...this.size);
    gl.uniform1f(u.uSeed, this.seed);
    this.blit(this.grain);

    u = this.use('composite', this.grain.texel);
    gl.uniform1i(u.uGrain, this.grain.bind(0));
    for (const [name, key] of [['uBrown', 'brown'], ['uBrownAlt', 'brownAlt'], ['uVein', 'vein'], ['uCream', 'cream'], ['uCreamAlt', 'creamAlt']]) {
      gl.uniform3fv(u[name], hex(PALETTE[key]));
    }
    this.blit(null);
  }

  frame(now, dt) {
    this.playGestures(now);
    if (this.fluid) this.simulate(dt);
    this.render();
  }

  // Drops resolution if frames are slow
  adapt(ms) {
    this.frameTimes.push(ms);
    if (this.frameTimes.length < 45) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > 24 && this.quality > 0.55) { this.quality -= 0.15; this.resize(); }
  }

  start() {
    if (this.running || !this.gl) return;
    this.running = true;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const gap = now - last;
      last = now;
      // A long gap is the tab having been hidden, not slow drawing: it must not lower the resolution
      if (gap < 250) this.adapt(gap); else this.frameTimes = [];
      const dt = Math.min(1 / 30, Math.max(1 / 240, gap / 1000));
      if (!reduce) this.t += dt;
      this.frame(now, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
}

Wood.UNIT = 440;        // css px per unit of the board: sets how fine the streaks are
Wood.BRUSH = 40;        // css px: the reach of the pointer
Wood.FORCE = 0.9;       // how much of the pointer's speed the liquid takes
Wood.AMBIENT = 0;       // a slow current of its own (0: the wood only moves when touched)
Wood.CURL = 2;          // vorticity confinement: how much the liquid curls
Wood.VISCOSITY = 1.6;   // how fast motion dies down (per second)
Wood.RELAX = 0.02;      // how fast the board returns to its original grain (per second)
Wood.HEAL = 0.35;       // how much torn places are smoothed each frame

window.Wood = Wood;
window.WOOD_PALETTE = PALETTE;
