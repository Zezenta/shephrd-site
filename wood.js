// Wood that grows under the pointer.
//
// The grain is a slice of a 3D pattern. Where the pointer passes, that slice moves forward in
// the third dimension, only there: streaks merge, split and reconnect in place, keeping their
// width, instead of being dragged or squeezed. How much it changes depends on the distance the
// pointer covers, not on its speed. The change stays (the board keeps what you did to it).
// Scrolling moves the whole slice a little, and back when you scroll back.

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

// Gradient noise in 2D and 3D on integer hashes (no sin() artefacts at large coordinates)
const NOISE = `
uvec2 pcg2d(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  return v;
}
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec2 grad2(vec2 i) {
  uvec2 h = pcg2d(uvec2(ivec2(i)));
  float a = float(h.x & 65535u) * (6.2831853 / 65536.0);
  return vec2(cos(a), sin(a));
}
vec3 grad3(vec3 i) {
  uvec3 h = pcg3d(uvec3(ivec3(i)));
  return normalize(vec3(h & 1023u) / 511.5 - 1.0 + 1e-4);
}
float gnoise(vec2 p) {                       // about -0.7..0.7
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(grad2(i), f), dot(grad2(i + vec2(1, 0)), f - vec2(1, 0)), u.x),
             mix(dot(grad2(i + vec2(0, 1)), f - vec2(0, 1)), dot(grad2(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y);
}
float gnoise3(vec3 p) {                      // about -0.8..0.8
  vec3 i = floor(p), f = p - i;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n000 = dot(grad3(i), f);
  float n100 = dot(grad3(i + vec3(1, 0, 0)), f - vec3(1, 0, 0));
  float n010 = dot(grad3(i + vec3(0, 1, 0)), f - vec3(0, 1, 0));
  float n110 = dot(grad3(i + vec3(1, 1, 0)), f - vec3(1, 1, 0));
  float n001 = dot(grad3(i + vec3(0, 0, 1)), f - vec3(0, 0, 1));
  float n101 = dot(grad3(i + vec3(1, 0, 1)), f - vec3(1, 0, 1));
  float n011 = dot(grad3(i + vec3(0, 1, 1)), f - vec3(0, 1, 1));
  float n111 = dot(grad3(i + vec3(1, 1, 1)), f - vec3(1, 1, 1));
  return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
             mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * gnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s;
}
`;

const SHADERS = {
  // The pointer moves the slice forward under a soft brush, long along the fibres, so a fibre
  // changes evenly along its length instead of being cut into pieces
  paint: HEAD + `
uniform sampler2D uField;
uniform vec2 uPoint;
uniform float uAmount, uRadius, uAspect, uStretch;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  vec2 along = normalize(vec2(-0.36, 1.0));
  float a = dot(p, along), c = dot(p, vec2(along.y, -along.x));
  o = vec4(texture(uField, vUv).r + uAmount * exp(-(c * c + a * a / (uStretch * uStretch)) / uRadius), 0.0, 0.0, 1.0);
}`,

  // What is shown follows what was painted over a fraction of a second: the fibres flow
  // into their new connections instead of jumping
  ease: HEAD + `
uniform sampler2D uShown, uTarget;
uniform float uAmount;
void main() { o = vec4(mix(texture(uShown, vUv).r, texture(uTarget, vUv).r, uAmount), 0.0, 0.0, 1.0); }`,

  // Brush edges soften a little, so the change has no border
  soften: HEAD + `
uniform sampler2D uField;
uniform float uAmount;
void main() {
  float c = texture(uField, vUv).r;
  float a = 0.25 * (texture(uField, vL).r + texture(uField, vR).r + texture(uField, vT).r + texture(uField, vB).r);
  o = vec4(mix(c, a, uAmount), 0.0, 0.0, 1.0);
}`,

  // The board. Fibres lean and wander; streaks are thin across them and long along them;
  // z (from the brush and the scroll) picks the slice
  grain: HEAD + NOISE + `
uniform sampler2D uField;
uniform vec2 uSize;
uniform float uSeed, uZ;
void main() {
  vec2 m = vUv * uSize;
  float z = texture(uField, vUv).r + uZ;
  vec2 q = m + uSeed * vec2(13.1, 7.7);
  float f1 = fbm(q * vec2(0.75, 0.42));               // the bends stay; only connections change
  float f2 = fbm(q * vec2(1.8, 1.0) + 4.0);
  float w = q.x + 0.36 * q.y + 0.75 * f1 + 0.1 * f2;    // across the fibres
  float s = q.y + 0.3 * f1;                              // along them

  float n1 = gnoise3(vec3(w * 54.0, s * 1.6, z));
  float n2 = gnoise3(vec3(w * 112.0 + 3.7, s * 2.8 + 1.3, z * 1.4 + 5.0));
  float n3 = gnoise(vec2(w * 180.0 + 9.1, s * 4.0 + 4.2));
  float band = gnoise3(vec3(w * 6.0 + 2.0, s * 0.6, z * 0.4 + 9.0));
  float v = 0.55 * n1 + 0.22 * n2 + 0.07 * n3 + 0.3 * band;

  float fw = fwidth(v) * 0.7 + 1e-4;
  float cream = smoothstep(0.035 - fw, 0.035 + fw, v);
  float vein = smoothstep(-0.26, -0.46, v);
  float h = smoothstep(-0.22, 0.3, v);
  o = vec4(cream, vein, h, band * 0.6 + 0.5);
}`,

  // Colour, a little relief from a fixed light and a little film grain. Where the fibres are
  // still moving to follow the pointer, the oiled wood catches a warm light, so a touch is felt
  composite: HEAD + `
uniform sampler2D uGrain, uShown, uTarget;
uniform vec3 uBrown, uBrownAlt, uVein, uCream, uCreamAlt;
uniform float uSheen;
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
  float moving = clamp(abs(texture(uTarget, vUv).r - texture(uShown, vUv).r) * uSheen, 0.0, 1.0);
  moving = moving * moving * (3.0 - 2.0 * moving);
  float spec = pow(max(dot(N, normalize(vec3(0.2, 0.35, 1.0))), 0.0), 24.0);
  col = mix(col, col * 1.22 + vec3(0.06, 0.035, 0.0), moving * 0.85) + spec * moving * vec3(0.16, 0.12, 0.07);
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
    u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

/* ------------------------------------------------------------------ Wood */

class Wood {
  constructor(canvas, { seed = 0 } = {}) {
    this.canvas = canvas;
    this.seed = seed;
    this.t = 0;
    this.z = 0;                   // the whole board's slice (set from the scroll)
    this.running = false;
    this.quality = 1;
    this.frameTimes = [];
    this.dabs = [];               // brush dabs waiting for the next frame
    this.strokes = [];            // scripted pointer paths
    this.pointer = null;          // last pointer position in css px, inside the canvas

    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false });
    this.gl = gl;
    if (!gl) { canvas.style.background = PALETTE.brown; return; }
    // A float target keeps the brush's small steps; without it the board is drawn, unchangeable
    this.paintable = !!gl.getExtension('EXT_color_buffer_float');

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
    const dpr = Math.min(window.devicePixelRatio || 1, Wood.COARSE ? 1 : 1.5) * this.quality;   // a fine grain is lost on a phone
    const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
    this.css = [w, h];
    this.aspect = w / h;
    this.size = [w / Wood.UNIT, h / Wood.UNIT];
    this.canvas.width = cw;
    this.canvas.height = ch;

    if (this.grain) this.grain.free();
    this.grain = this.target(cw, ch, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);

    // The brush's field: one cell per ~4 css px. Kept across resizes of the same size.
    const fw = Math.min(1024, Math.ceil(w / 4)), fh = Math.min(1024, Math.ceil(h / 4));
    if (this.paintable && !(this.field && this.field.w === fw && this.field.h === fh)) {
      if (this.field) this.field.free();
      if (this.shown) this.shown.free();
      this.field = this.pair(fw, fh, gl.R16F, gl.RED, gl.HALF_FLOAT);
      this.shown = this.pair(fw, fh, gl.R16F, gl.RED, gl.HALF_FLOAT);
      if (!this.field.ok || !this.shown.ok) this.paintable = false;
    }
    if (!this.paintable && !this.blank) this.blank = this.target(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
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
    if (this.pointer) this.stroke(this.pointer, [p.x, p.y], e.buttons ? 2 : 1);
    this.pointer = [p.x, p.y];
  }

  // A pointer movement from a to b (css px). Dabs every half radius; each adds in proportion to
  // the distance it covers, so a pass changes the board by the same amount at any speed.
  stroke(a, b, gain = 1) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    const r = Wood.BRUSH;
    const steps = Math.min(40, Math.ceil(len / (r * 0.5)));
    const each = (Wood.GROWTH * gain * Math.min(len, r * 20)) / r / steps;
    for (let i = 1; i <= steps; i++) {
      this.dabs.push({ x: a[0] + (dx * i) / steps, y: a[1] + (dy * i) / steps, amount: each });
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
      if (s.last) this.stroke(s.last, p);
      s.last = p;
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

  paint(dt) {
    const gl = this.gl, f = this.field;
    let u = this.use('ease');
    gl.uniform1i(u.uShown, this.shown.read.bind(0));
    gl.uniform1i(u.uTarget, f.read.bind(1));
    gl.uniform1f(u.uAmount, 1 - Math.exp(-dt / Wood.FLOW));
    this.blit(this.shown.write); this.shown.swap();
    if (!this.dabs.length) return;
    for (const d of this.dabs) {
      u = this.use('paint');
      gl.uniform1i(u.uField, f.read.bind(0));
      gl.uniform1f(u.uStretch, Wood.STRETCH);
      gl.uniform2f(u.uPoint, d.x / this.css[0], 1 - d.y / this.css[1]);
      gl.uniform1f(u.uAmount, d.amount);
      gl.uniform1f(u.uRadius, Math.pow(Wood.BRUSH / this.css[1], 2));
      gl.uniform1f(u.uAspect, this.aspect);
      this.blit(f.write); f.swap();
    }
    this.dabs.length = 0;
    u = this.use('soften', f.texel);
    gl.uniform1i(u.uField, f.read.bind(0));
    gl.uniform1f(u.uAmount, 0.5);
    this.blit(f.write); f.swap();
  }

  render() {
    const gl = this.gl;
    if (!gl || !this.grain) return;
    let u = this.use('grain');
    gl.uniform1i(u.uField, (this.paintable ? this.shown.read : this.blank).bind(0));
    gl.uniform2f(u.uSize, ...this.size);
    gl.uniform1f(u.uSeed, this.seed);
    gl.uniform1f(u.uZ, this.z);
    this.blit(this.grain);

    u = this.use('composite', this.grain.texel);
    gl.uniform1i(u.uGrain, this.grain.bind(0));
    gl.uniform1i(u.uShown, (this.paintable ? this.shown.read : this.blank).bind(1));
    gl.uniform1i(u.uTarget, (this.paintable ? this.field.read : this.blank).bind(2));
    gl.uniform1f(u.uSheen, Wood.SHEEN);
    for (const [name, key] of [['uBrown', 'brown'], ['uBrownAlt', 'brownAlt'], ['uVein', 'vein'], ['uCream', 'cream'], ['uCreamAlt', 'creamAlt']]) {
      gl.uniform3fv(u[name], hex(PALETTE[key]));
    }
    this.blit(null);
  }

  // Draws only while something changes: a still board costs nothing, which phones need
  frame(now, dt) {
    this.playGestures(now);
    if (this.dabs.length) this.settleUntil = now + Wood.FLOW * 7000;   // until the fibres have settled
    const busy = this.dabs.length || this.strokes.length || this.z !== this.drawnZ || now < (this.settleUntil || 0);
    if (!busy) return;
    if (this.paintable) this.paint(dt);
    else this.dabs.length = 0;
    this.render();
    this.drawnZ = this.z;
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
      if (gap < 250 && now < (this.settleUntil || 0)) this.adapt(gap); else if (gap >= 250) this.frameTimes = [];
      const dt = Math.min(1 / 30, Math.max(1 / 240, gap / 1000));
      this.t += reduce ? 10 : dt;
      this.frame(now, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
}

Wood.UNIT = 440;        // css px per unit of the board: sets how fine the streaks are
Wood.BRUSH = 105;       // css px: the reach of the pointer
Wood.GROWTH = 0.8;      // how much one pass of the pointer changes the grain
Wood.STRETCH = 3.5;     // the brush is this many times longer along the fibres
Wood.FLOW = 0.28;
Wood.SHEEN = 3.0;       // how brightly the wood catches the light where the pointer moved it       // seconds the fibres take to settle into their new shape
Wood.SCROLL = 0.00022;  // how much scrolling changes the whole board, per px
Wood.COARSE = matchMedia('(pointer: coarse)').matches;   // a touch screen, usually a phone

window.Wood = Wood;
window.WOOD_PALETTE = PALETTE;
