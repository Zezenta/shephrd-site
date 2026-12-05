// Wood grain in WebGL: long cream streaks on rust brown, bent around knots, and a velocity
// field the pointer stirs, so the grain smears and settles back like a thick liquid.

const VERT = `#version 300 es
in vec2 a;
out vec2 vUv;
void main() { vUv = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

// Velocity field: advected by itself, slowly forgotten, pushed by the pointer
const SIM = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uVel;
uniform vec2 uTexel, uMouse, uForce;
uniform float uAspect, uDt, uRadius;
void main() {
  vec2 v = texture(uVel, vUv).xy;
  vec2 back = vUv - v * uDt * vec2(1.0 / uAspect, 1.0);
  v = texture(uVel, back).xy;
  vec2 avg = 0.25 * (texture(uVel, back + vec2(uTexel.x, 0.0)).xy + texture(uVel, back - vec2(uTexel.x, 0.0)).xy
                   + texture(uVel, back + vec2(0.0, uTexel.y)).xy + texture(uVel, back - vec2(0.0, uTexel.y)).xy);
  v = mix(v, avg, 0.22) * pow(0.12, uDt);           // viscous: spreads, then fades in about a second
  vec2 d = vUv - uMouse;
  d.x *= uAspect;
  v += uForce * exp(-dot(d, d) / (uRadius * uRadius));
  o = vec4(clamp(v, -4.0, 4.0), 0.0, 1.0);
}`;

const WOOD = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uVel;
uniform float uTime, uSeed;
uniform vec2 uSize;                                    // canvas size in grain units
uniform vec3 uKnots[3];
uniform vec3 uWood, uWoodDeep, uCream;

vec2 hash(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
float noise(vec2 p) {                                  // gradient noise, about -0.7..0.7
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(hash(i), f), dot(hash(i + vec2(1, 0)), f - vec2(1, 0)), u.x),
             mix(dot(hash(i + vec2(0, 1)), f - vec2(0, 1)), dot(hash(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}

void main() {
  vec2 vel = texture(uVel, vUv).xy;
  vec2 p = vUv * uSize;                               // the same grain size on any canvas
  p -= vel * 0.16;                                    // the stir
  p.y += uTime * 0.012;                                // the grain drifts, barely

  // Across-the-grain coordinate: lines of equal w are the fibres
  float w = p.x
    + 0.16 * sin(p.y * 2.3 + uSeed)
    + 0.30 * fbm(vec2(p.y * 0.75, uSeed * 3.1))
    - 0.28 * p.y;                                      // they lean, as in the photo
  for (int k = 0; k < 3; k++) {
    vec2 d = p - uKnots[k].xy;
    d.y *= 0.55;
    float r = uKnots[k].z;
    w += d.x / (abs(d.x) + 0.015) * r * 0.85 * exp(-dot(d, d) / (r * r * 1.6));
  }

  // Long streaks: thin across the grain, stretched along it
  float n = fbm(vec2(w * 30.0, p.y * 1.3 + uSeed));
  float fine = fbm(vec2(w * 95.0 + 3.0, p.y * 4.0));
  float v = n + 0.4 * fine + 0.18 * fbm(vec2(w * 6.0, p.y * 0.5 + 7.0));
  float aa = fwidth(v) * 0.9;
  float cream = smoothstep(0.07 - aa, 0.07 + aa, v);
  float deep = smoothstep(-0.12, -0.42, v) * 0.45;
  vec3 col = mix(mix(uWood, uWoodDeep, deep), uCream, cream);
  o = vec4(col, 1.0);
}`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const PALETTE = { wood: '#8c4414', woodDeep: '#6f300b', cream: '#fbe3b3' };

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function program(gl, frag, names) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, 'a');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (const n of names) u[n] = gl.getUniformLocation(p, n);
  return { p, u };
}

class Wood {
  constructor(canvas, { seed = 0, knots = 3 } = {}) {
    this.canvas = canvas;
    this.seed = seed;
    this.knotCount = knots;
    this.t = 0;
    this.running = false;
    this.pointer = null;          // last pointer position, in uv
    this.force = [0, 0];
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    this.gl = gl;
    if (!gl) { canvas.style.background = PALETTE.wood; return; }
    // Half floats keep small velocities; without them the wood still shows, only not stirred
    this.liquid = !!gl.getExtension('EXT_color_buffer_float');

    this.sim = program(gl, SIM, ['uVel', 'uTexel', 'uMouse', 'uForce', 'uAspect', 'uDt', 'uRadius']);
    this.wood = program(gl, WOOD, ['uVel', 'uTime', 'uSize', 'uSeed', 'uKnots', 'uWood', 'uWoodDeep', 'uCream']);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    window.addEventListener('pointermove', (e) => this.move(e), { passive: true });
  }

  makeField(w, h) {
    const gl = this.gl;
    const make = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (this.liquid) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(this.liquid ? 0 : 0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, fb };
    };
    this.field = { w, h, read: make(), write: make() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize() {
    const gl = this.gl;
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.aspect = w / h;
    this.size = [w / Wood.UNIT, h / Wood.UNIT];
    const fh = 128, fw = Math.max(16, Math.round(fh * this.aspect));
    if (!this.field || this.field.w !== fw) this.makeField(fw, fh);
    // Knots: off-center, in the coordinates the shader uses (x scaled by the aspect)
    const s = this.seed;
    this.knots = [];
    for (let i = 0; i < 3; i++) {
      this.knots.push(
        this.size[0] * (0.2 + 0.6 * ((Math.sin(s * 3.1 + i * 2.3) + 1) / 2)),
        this.size[1] * (0.2 + 0.6 * ((Math.cos(s * 1.7 + i * 1.9) + 1) / 2)),
        i < this.knotCount ? 0.07 + 0.03 * ((i + Math.round(s)) % 3) : 0.0001,
      );
    }
    this.draw(0);
  }

  move(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
    if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) { this.pointer = null; return; }
    if (this.pointer) {
      // Pointer speed in field units (the height is 1)
      this.force[0] += (x - this.pointer[0]) * this.aspect * 26;
      this.force[1] += (y - this.pointer[1]) * 26;
    }
    this.pointer = [x, y];
  }

  draw(dt) {
    const gl = this.gl;
    if (!gl || !this.field) return;
    const f = this.field;
    if (this.liquid && dt > 0) {
      const u = this.sim.u;
      gl.useProgram(this.sim.p);
      gl.viewport(0, 0, f.w, f.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.write.fb);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, f.read.tex);
      gl.uniform1i(u.uVel, 0);
      gl.uniform2f(u.uTexel, 1 / f.w, 1 / f.h);
      gl.uniform2f(u.uMouse, ...(this.pointer || [-10, -10]));
      gl.uniform2f(u.uForce, ...this.force);
      gl.uniform1f(u.uAspect, this.aspect);
      gl.uniform1f(u.uDt, dt);
      gl.uniform1f(u.uRadius, 0.075);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      [f.read, f.write] = [f.write, f.read];
      this.force = [0, 0];
    }
    const u = this.wood.u;
    gl.useProgram(this.wood.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, f.read.tex);
    gl.uniform1i(u.uVel, 0);
    gl.uniform1f(u.uTime, this.t);
    gl.uniform2f(u.uSize, ...this.size);
    gl.uniform1f(u.uSeed, this.seed);
    gl.uniform3fv(u.uKnots, this.knots);
    gl.uniform3fv(u.uWood, hex(PALETTE.wood));
    gl.uniform3fv(u.uWoodDeep, hex(PALETTE.woodDeep));
    gl.uniform3fv(u.uCream, hex(PALETTE.cream));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  start() {
    if (this.running || !this.gl) return;
    this.running = true;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    const frame = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!reduce) this.t += dt;
      this.draw(dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  stop() { this.running = false; }
}
Wood.UNIT = 760;                // CSS pixels per grain unit: how big the streaks are

window.Wood = Wood;
window.WOOD_PALETTE = PALETTE;
