// The Nordic variant. The same wood, as a teak slat panel on felt: the felt goes up, the slats
// rise onto it one by one, and with scroll the panel widens until it fills the room. The sun
// through the window moves with the scroll. The agents get a band of Norwegian knitting.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// One polygon made of several rectangles; the path walks back over the same anchor points,
// so the joins enclose no area
function slatsPolygon(rects) {
  const pts = [];
  for (const [l, t, r, b] of rects) pts.push([l, t], [r, t], [r, b], [l, b], [l, t]);
  for (let i = rects.length - 2; i >= 0; i--) pts.push([rects[i][0], rects[i][1]]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
}

// Slats inside a box, all rising from the bottom; q[i] is how much of slat i shows
function slatRects(box, q, gap) {
  const [L, T, R, B] = box;
  const w = (R - L - gap * (q.length - 1)) / q.length;
  return q.map((p, i) => {
    const l = L + i * (w + gap);
    return [l, B - (B - T) * p, l + w, B];
  });
}

/* ---------------- hero ---------------- */
const hero = document.getElementById('hero');
const stage = document.getElementById('stage');
const plank = document.getElementById('plank');
const felt = document.getElementById('felt');
const copy = document.querySelector('.copy');
const spec = document.getElementById('spec');
const card = document.getElementById('demo-stage');
const clipsBar = document.getElementById('clips');
const hint = document.getElementById('scroll-hint');
const nav = document.querySelector('.nav');
const heroWood = new Wood(document.getElementById('wood-hero'), { seed: 0.4 });
heroWood.start();
const woods = [heroWood];
const introStart = performance.now() + 200;

function heroBox(W, H) {
  return W < 820
    ? [W * 0.06, H * 0.64, W * 0.94, H * 0.955]
    : [W * 0.575, H * 0.13, W * 0.915, H * 0.87];
}

let heroDrawn = '';
function renderHero(now) {
  const W = plank.clientWidth, H = plank.clientHeight;
  const scrollable = hero.offsetHeight - innerHeight;
  const p = clamp(-hero.getBoundingClientRect().top / scrollable);
  const e = easeInOut(clamp(p / 0.62));
  const t = reduceMotion ? 10 : (now - introStart) / 1000;
  // Once the intro is over, the hero only changes with the scroll or the size: skip still frames
  const key = `${p.toFixed(5)} ${W} ${H} ${document.documentElement.dataset.theme}`;
  if (t > 4.5 && key === heroDrawn) { requestAnimationFrame(renderHero); return; }
  if (t > 4.5) heroDrawn = key;

  const box = heroBox(W, H).map((v, i) => lerp(v, [0, 0, W, H][i], e));
  // The felt goes up first
  const f = easeOutExpo(clamp(t / 0.9));
  felt.style.left = `${box[0]}px`;
  felt.style.width = `${box[2] - box[0]}px`;
  felt.style.top = `${lerp(box[3], box[1], f)}px`;
  felt.style.height = `${(box[3] - box[1]) * f}px`;
  // then the slats rise onto it, one after another
  const n = W < 820 ? 7 : 9;
  const q = Array.from({ length: n }, (_, i) =>
    Math.max(easeOutExpo(clamp((t - 0.45 - i * 0.075) / 1.3)), clamp(e * 4)));
  const gap = lerp(W < 820 ? 6 : 9, 0, clamp(e * 1.4));
  plank.style.clipPath = slatsPolygon(slatRects(box, q, gap));

  const show = (from, len) => easeOutExpo(clamp((t - from) / len));
  // Faded text must not sit over the wood catching the pointer
  const copyOpacity = show(0.3, 0.9) * (1 - clamp(e * 2.2));
  copy.style.opacity = copyOpacity.toFixed(3);
  copy.style.pointerEvents = copyOpacity < 0.5 ? 'none' : '';
  copy.style.visibility = copyOpacity === 0 && t > 1 ? 'hidden' : '';
  copy.style.transform = `translate(${-e * 90}px, ${W < 820 ? 0 : '-50%'}) translateY(${(1 - show(0.3, 0.9)) * 18}px)`;
  const specOpacity = show(0.9, 0.9) * (1 - clamp(e * 3));
  spec.style.opacity = specOpacity.toFixed(3);
  spec.style.visibility = specOpacity === 0 && t > 1.5 ? 'hidden' : '';

  const c = clamp((e - 0.72) / 0.25);
  card.style.opacity = c.toFixed(3);
  card.style.transform = `translate(-50%, -50%) scale(${lerp(0.95, 1, easeOutExpo(c))})`;
  card.style.pointerEvents = c > 0.5 ? 'auto' : 'none';
  stage.dataset.demo = c > 0.5 ? 'on' : '';
  clipsBar.style.opacity = c.toFixed(3);
  clipsBar.style.pointerEvents = c > 0.5 ? 'auto' : 'none';
  hint.style.opacity = (show(1.2, 0.8) * (1 - clamp(e * 5))).toFixed(3);
  stage.style.setProperty('--sun', p.toFixed(4));
  nav.classList.toggle('on-wood', e > 0.9 && p < 0.999);
  nav.classList.toggle('solid', p >= 0.999);

  if (hero.getBoundingClientRect().bottom < 0) heroWood.stop(); else heroWood.start();
  requestAnimationFrame(renderHero);
}
requestAnimationFrame(renderHero);

// Once the slats are in, an invisible hand passes over the panel: it is alive
if (!reduceMotion) {
  setTimeout(() => {
    const W = plank.clientWidth, H = plank.clientHeight;
    const [L, T, R, B] = heroBox(W, H).map((v, i) => v / (i % 2 ? H : W));
    const x = (k) => L + (R - L) * k, y = (k) => T + (B - T) * k;
    heroWood.gesture([[x(0.5), y(0.1)], [x(0.25), y(0.32)], [x(0.75), y(0.55)], [x(0.4), y(0.76)], [x(0.55), y(0.93)]], 2100);
  }, 1900);
}

/* ---------------- the footer slab, revealed in slats from the middle out ---------------- */
document.querySelectorAll('.reveal').forEach((el, k) => {
  const wood = new Wood(el.querySelector('canvas'), { seed: 2.1 + k * 1.7 });
  woods.push(wood);
  const n = 11;
  let shownAt = null;
  const frame = (now) => {
    const W = el.clientWidth, H = el.clientHeight;
    const t = reduceMotion ? 10 : (now - shownAt) / 1000;
    const q = Array.from({ length: n }, (_, i) => easeOutExpo(clamp((t - Math.abs(i - (n - 1) / 2) * 0.07) / 1.1)));
    const gap = lerp(6, 0, clamp((t - 0.9) / 0.6));
    el.style.clipPath = slatsPolygon(slatRects([0, 0, W, H], q, gap));
    if (t < 2) requestAnimationFrame(frame);
    else el.style.clipPath = 'none';
  };
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      wood.start();
      if (shownAt === null) { shownAt = performance.now(); requestAnimationFrame(frame); }
    } else {
      wood.stop();
    }
  }, { threshold: 0.2 }).observe(el.parentElement);  // the element itself is clipped away
});

/* ---------------- knitting ---------------- */
// Rows of a Norwegian sweater: a teak stripe, a zigzag, a row of eight-petalled Selbu stars
// with small crosses between them, the zigzag again, the stripe again. One repeat is TILE
// stitches wide; each stitch is a V of two slanted legs, every one a little different.
const knit = document.getElementById('knit');
const TILE = 20, STITCH_W = 10, STITCH_H = 8;
// Charcoal and undyed wool, with a teak stripe: the knitting is the picture, so it keeps its colour.
// In the dark theme it is knitted the other way round, dark stars on white, as Selbu mittens are.
const YARNS = {
  // H: the crook of the knitted logo, honey on charcoal, oiled teak on undyed wool
  light: { M: [42, 42, 42], P: [236, 232, 224], A: [140, 68, 20], H: [208, 149, 92], gap: 'rgb(22, 22, 22)' },
  dark: { M: [234, 231, 224], P: [38, 38, 38], A: [140, 68, 20], H: [110, 53, 18], gap: 'rgb(196, 193, 187)' },
};
const theme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

// The logo (logo/final) charted in stitches: 'P' for the prompt, 'H' for the crook, null for wool.
// A stitch is wider than tall, so the chart has fewer columns than rows to keep the mark's shape.
function logoChart(rows, weight = 14) {
  const cols = Math.round(rows * STITCH_H / STITCH_W), k = 8;
  const mask = (d) => {
    const c = document.createElement('canvas');
    c.width = cols * k; c.height = rows * k;
    const g = c.getContext('2d');
    g.scale(c.width / 78, c.height / 78); g.translate(-7, -10);
    Object.assign(g, { lineWidth: weight, lineCap: 'round', lineJoin: 'round' });
    g.stroke(new Path2D(d));
    const px = g.getImageData(0, 0, c.width, c.height).data;
    return (x, y) => {
      let sum = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) sum += px[((y * k + j) * c.width + x * k + i) * 4 + 3];
      return sum / (k * k * 255) > 0.45;
    };
  };
  const chev = mask('M14 30l18 16-18 16'), crook = mask('M46 80V34a16 16 0 0 1 32 0v8');
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : crook(x, y) ? 'H' : chev(x, y) ? 'P' : null);
  return { cols, rows, at };
}

function knitRows() {
  const zig = (k) => (x) => ((x % 4) + 4) % 4 === k || (k === 1 && x % 4 === 3);
  const rows = [
    () => 'M', () => 'A', () => 'M',
    (x) => (zig(0)(x) ? 'P' : 'M'), (x) => (zig(1)(x) ? 'P' : 'M'), (x) => (zig(2)(x) ? 'P' : 'M'),
    () => 'M',
  ];
  const logo = logoChart(17);
  const left = Math.floor((TILE - logo.cols) / 2);
  for (let y = 8; y >= -8; y--) {
    rows.push((x) => {
      const mark = logo.at(x - left, 8 - y);     // the logo where the Selbu star used to be
      if (mark) return mark;
      const dx = Math.min(x, TILE - x);          // the cross, at the seam between two stars
      return (dx === 0 && Math.abs(y) <= 1) || (dx === 1 && y === 0) ? 'P' : 'M';
    });
  }
  rows.push(() => 'M',
    (x) => (zig(2)(x) ? 'P' : 'M'), (x) => (zig(1)(x) ? 'P' : 'M'), (x) => (zig(0)(x) ? 'P' : 'M'),
    () => 'M', () => 'A', () => 'M');
  return rows;
}

// A stable random number per stitch leg, so a stitch redrawn later looks exactly the same
const hash = (x, y, s) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

// One stitch: two slanted legs (a V), each with a little light on top.
// dx, dy and turn displace it when the pointer ruffles the wool.
function stitch(g, x, r, colour, dx = 0, dy = 0, turn = 0, hx = x) {
  const cx = x * STITCH_W + STITCH_W / 2 + dx, cy = r * STITCH_H + STITCH_H / 2 + dy;
  for (const s of [-1, 1]) {
    const k = 0.9 + hash(hx, r, s) * 0.16, a = s * 0.52 + turn * (s > 0 ? 1 : 0.7);
    g.fillStyle = `rgb(${colour.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;
    g.beginPath();
    g.ellipse(cx + s * STITCH_W * 0.22, cy, STITCH_W * 0.25, STITCH_H * 0.66, a, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.07)';
    g.beginPath();
    g.ellipse(cx + s * STITCH_W * 0.25, cy - STITCH_H * 0.18, STITCH_W * 0.12, STITCH_H * 0.3, a, 0, Math.PI * 2);
    g.fill();
  }
}

const KNIT_REPS = 3;                              // three repeats, so the variation does not show a period
const knitRowsCache = { rows: null };
const knitColour = (x, r) => {
  const rows = knitRowsCache.rows || (knitRowsCache.rows = knitRows());
  return YARNS[theme()][rows[r]((x % TILE + TILE) % TILE)];
};

function knitTile(dpr) {
  const YARN = YARNS[theme()];
  const rows = knitRowsCache.rows || (knitRowsCache.rows = knitRows());
  const w = TILE * KNIT_REPS * STITCH_W, h = rows.length * STITCH_H;
  const c = document.createElement('canvas');
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = YARN.gap;
  g.fillRect(0, 0, w, h);
  rows.forEach((row, r) => {
    for (let x = 0; x < TILE * KNIT_REPS; x++) stitch(g, x, r, YARN[row(x % TILE)]);
  });
  return { canvas: c, w, h, rows: rows.length };
}

if (knit) {
  let tile = null, dprUsed = 0, queued = false;
  // Where the pointer has been lately: the wool there is ruffled, and settles again
  const trail = [];
  const RUFFLE_RADIUS = 46, RUFFLE_LIFE = 900;
  let shiftCss = 0;
  let glide = null;                               // the sideways drift, eased towards the scroll

  const ruffle = (g, dpr, now) => {
    while (trail.length && now - trail[0].t > RUFFLE_LIFE) trail.shift();
    if (!trail.length) return false;
    const cols = TILE * KNIT_REPS;
    // The box of stitches the trail can reach, plus one stitch, since legs overlap their neighbours
    let x0 = Infinity, x1 = -Infinity;
    for (const p of trail) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); }
    x0 -= RUFFLE_RADIUS + STITCH_W; x1 += RUFFLE_RADIUS + STITCH_W;
    // On whole device pixels: a clip edge between two pixels would leave a faint seam
    x0 = Math.floor(x0 * dpr) / dpr; x1 = Math.ceil(x1 * dpr) / dpr;
    const c0 = Math.floor((x0 + shiftCss) / STITCH_W) - 1, c1 = Math.ceil((x1 + shiftCss) / STITCH_W) + 1;
    g.save();
    g.scale(dpr, dpr);
    g.beginPath(); g.rect(x0, 0, x1 - x0, tile.h); g.clip();
    g.fillStyle = YARNS[theme()].gap;
    g.fillRect(x0, 0, x1 - x0, tile.h);
    g.translate(-shiftCss, 0);
    for (let r = 0; r < tile.rows; r++) {
      const cy = r * STITCH_H + STITCH_H / 2;
      for (let c = c0; c <= c1; c++) {
        const cx = c * STITCH_W + STITCH_W / 2 - shiftCss;
        let e = 0;
        for (const p of trail) {
          const d = Math.hypot(cx - p.x, cy - p.y);
          if (d < RUFFLE_RADIUS) e = Math.max(e, (1 - d / RUFFLE_RADIUS) ** 2 * (1 - (now - p.t) / RUFFLE_LIFE));
        }
        const xm = ((c % cols) + cols) % cols;
        if (e < 0.01) { stitch(g, c, r, knitColour(xm, r), 0, 0, 0, xm); continue; }
        const ph = hash(xm, r, 3) * 6.283, w = now / 1000 * 22;
        stitch(g, c, r, knitColour(xm, r),
          Math.sin(ph + w) * 2.6 * e, Math.cos(ph * 1.7 + w * 0.8) * 1.8 * e, Math.sin(ph * 2.3 + w * 1.3) * 0.45 * e, xm);
      }
    }
    g.restore();
    return true;
  };

  const draw = (now = performance.now()) => {
    queued = false;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const key = `${dpr} ${theme()}`;
    if (!tile || key !== dprUsed) { tile = knitTile(dpr); dprUsed = key; }
    const w = knit.clientWidth;
    knit.style.height = `${tile.h}px`;
    if (knit.width !== Math.round(w * dpr)) { knit.width = Math.round(w * dpr); knit.height = Math.round(tile.h * dpr); }
    const g = knit.getContext('2d');
    // The knitting moves sideways with the scroll, slowly, and eases into place, so a mouse
    // wheel that scrolls in steps does not make it jump
    const target = reduceMotion ? 0 : scrollY * 0.25;
    if (glide === null || Math.abs(target - glide) > tile.w * 4) glide = target;
    glide += (target - glide) * 0.18;
    const moving = Math.abs(target - glide) > 0.05;
    if (!moving) glide = target;
    shiftCss = ((glide % tile.w) + tile.w) % tile.w;
    const shift = Math.round(shiftCss * dpr);
    for (let x = -shift; x < knit.width; x += tile.canvas.width) g.drawImage(tile.canvas, x, 0);
    shiftCss = shift / dpr;
    if (ruffle(g, dpr, now) || moving) queue();
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  let visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) queue(); }).observe(knit);
  addEventListener('scroll', () => { if (visible && !reduceMotion) queue(); }, { passive: true });
  addEventListener('resize', queue);
  addEventListener('themechange', () => { tile = null; queue(); });
  if (!reduceMotion) {
    knit.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;   // a finger scrolling past should not ruffle it
      const box = knit.getBoundingClientRect();
      trail.push({ x: e.clientX - box.left, y: e.clientY - box.top, t: performance.now() });
      if (trail.length > 24) trail.shift();
      queue();
    });
  }
  queue();
}

/* ---------------- the name at the end, typed ---------------- */
const typed = document.querySelector('.footer-copy .big');
if (typed && !reduceMotion) {
  const word = typed.textContent;
  // Every letter keeps its place while hidden, so nothing moves as they appear
  typed.innerHTML = [...word].map((ch) => `<span class="key">${ch}</span>`).join('') + '<span class="caret"></span>';
  typed.setAttribute('aria-label', word);
  const keys = typed.querySelectorAll('.key'), caret = typed.querySelector('.caret');
  const place = (n) => (n ? keys[n - 1].after(caret) : typed.prepend(caret));
  place(0);
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    let n = 0;
    const next = () => {
      keys[n].classList.add('on');
      place(++n);
      // A person types unevenly: a little faster in the middle of the word
      if (n < keys.length) setTimeout(next, 70 + Math.random() * 110 + (n === 1 ? 120 : 0));
      else setTimeout(() => caret.classList.add('done'), 2600);
    };
    setTimeout(next, 500);
  }, { threshold: 0.6 });
  io.observe(typed);
}

/* ---------------- scrolling moves the grain a little, and back ---------------- */
const onScroll = () => { for (const w of woods) w.z = scrollY * Wood.SCROLL; };
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------------- light and dark ---------------- */
// On black the teak is oiled: a deeper, less orange brown with honey grain instead of cream,
// so the lightest thing on screen is the text, not the wood
const WOOD_LIGHT = { ...WOOD_PALETTE };
const WOOD_DARK = { brown: '#6e3512', brownAlt: '#62300f', vein: '#45200a', cream: '#d0955c', creamAlt: '#bf8250' };
const themeButton = document.getElementById('theme');
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  Object.assign(WOOD_PALETTE, t === 'dark' ? WOOD_DARK : WOOD_LIGHT);
  for (const w of woods) w.render();
  themeButton.textContent = t === 'dark' ? 'Light mode' : 'Dark mode';
  try { localStorage.setItem('shephrd-theme', t); } catch { /* private mode: it lasts this visit */ }
  dispatchEvent(new Event('themechange'));
}
themeButton.addEventListener('click', () => setTheme(theme() === 'dark' ? 'light' : 'dark'));
setTheme(theme());

/* ---------------- copy buttons ---------------- */
document.querySelectorAll('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.dataset.copy); } catch { return; }
    const hintEl = btn.querySelector('.copy-hint') || btn;
    const before = hintEl.textContent;
    hintEl.textContent = 'Copied';
    setTimeout(() => { hintEl.textContent = before; }, 1400);
  });
});

/* ---------------- On the wood: two recordings of one session, in three clips ---------------- */
{
  const phone = document.getElementById('demo-phone');
  const herdr = document.getElementById('demo-herdr');
  const title = document.getElementById('demo-term-title');
  const tabs = [...clipsBar.querySelectorAll('button')];
  const clips = tabs.map((b) => [Number(b.dataset.from), Number(b.dataset.to)]);
  const both = [phone, herdr];
  let current = 0, playing = false;
  const pick = (i) => {
    current = i;
    tabs.forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-selected', k === i); });
    for (const v of both) v.currentTime = clips[i][0] + 0.01;
  };
  tabs.forEach((b, i) => b.addEventListener('click', () => { pick(i); if (playing) for (const v of both) v.play().catch(() => {}); }));
  pick(0);
  // They play once the wood has filled the screen, and stop when it leaves
  const tick = () => {
    const want = !reduceMotion && stage.dataset.demo === 'on' && hero.getBoundingClientRect().bottom > innerHeight * 0.3;
    if (want !== playing) {
      playing = want;
      for (const v of both) {
        if (want && !v.offsetParent) continue;   // hidden by the layout: no need to decode it
        if (want) { if (v.preload === 'none') v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  phone.addEventListener('timeupdate', () => {
    const t = phone.currentTime, [from, to] = clips[current];
    if (t >= to - 0.05 || phone.ended) { pick((current + 1) % clips.length); return; }
    if (Math.abs(herdr.currentTime - t) > 0.2 && !herdr.seeking) herdr.currentTime = t;
    tabs[current].style.setProperty('--p', Math.max(0, Math.min(1, (t - from) / (to - from))).toFixed(3));
    tabs.forEach((b, k) => { if (k !== current) b.style.setProperty('--p', 0); });
    title.textContent = t < 31.8 ? 'herdr · company-backend' : 'herdr · company-frontend';
  });
  phone.addEventListener('ended', () => pick(0) || (playing && both.forEach((v) => v.play().catch(() => {}))));
}

// "See it" goes to the moment the wood has filled the screen
document.querySelectorAll('a[href="#watch"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  scrollTo({ top: hero.offsetTop + (hero.offsetHeight - innerHeight) * 0.75, behavior: reduceMotion ? 'auto' : 'smooth' });
}));
