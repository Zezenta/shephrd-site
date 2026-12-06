// Clip-path reveals: the wood shows through vertical rectangles (slats) that grow,
// then, in the hero, the plank widens with scroll until it fills the screen.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// One polygon made of several rectangles: each rect is traced, then the path walks back
// over the same anchor points, so the joins enclose no area.
function slatsPolygon(rects) {
  const pts = [];
  for (const [l, t, r, b] of rects) pts.push([l, t], [r, t], [r, b], [l, b], [l, t]);
  for (let i = rects.length - 2; i >= 0; i--) pts.push([rects[i][0], rects[i][1]]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
}

// Slats inside a box; progress q[i] is how much of slat i shows. Even slats grow up from
// the bottom, odd ones down from the top, like planks being slid into place.
function slatRects(box, q, gap) {
  const [L, T, R, B] = box;
  const n = q.length;
  const w = (R - L - gap * (n - 1)) / n;
  return q.map((p, i) => {
    const l = L + i * (w + gap), r = l + w;
    const h = (B - T) * p;
    return i % 2 === 0 ? [l, B - h, r, B] : [l, T, r, T + h];
  });
}

/* ---------------- hero ---------------- */
const hero = document.getElementById('hero');
const plank = document.getElementById('plank');
const copy = document.querySelector('.copy');
const card = document.getElementById('plank-card');
const hint = document.getElementById('scroll-hint');
const nav = document.querySelector('.nav');
const plankHint = document.getElementById('plank-hint');
const heroWood = new Wood(document.getElementById('wood-hero'), { seed: 0.4 });
heroWood.start();
const woods = [heroWood];

const SLATS = 5;
const introStart = performance.now() + 250;

function heroBox(W, H) {
  return W < 820
    ? [W * 0.06, H * 0.71, W * 0.94, H * 0.97]
    : [W * 0.585, H * 0.1, W * 0.905, H * 0.92];
}

function renderHero(now) {
  const W = plank.clientWidth, H = plank.clientHeight;
  const scrollable = hero.offsetHeight - innerHeight;
  const p = clamp(-hero.getBoundingClientRect().top / scrollable);
  const e = easeInOut(clamp(p / 0.62));

  const t = reduceMotion ? 10 : (now - introStart) / 1000;
  const q = Array.from({ length: SLATS }, (_, i) =>
    Math.max(easeOutExpo(clamp((t - i * 0.12) / 1.25)), clamp(e * 4)));

  const box = heroBox(W, H).map((v, i) => lerp(v, [0, 0, W, H][i], e));
  const gap = lerp(W < 820 ? 6 : 10, 0, clamp(e * 1.4));
  plank.style.clipPath = slatsPolygon(slatRects(box, q, gap));

  const introText = clamp((t - 0.35) / 0.9);
  // Faded text must not sit over the wood catching the pointer
  const copyOpacity = easeOutExpo(introText) * (1 - clamp(e * 2.2));
  copy.style.opacity = copyOpacity.toFixed(3);
  copy.style.pointerEvents = copyOpacity < 0.5 ? 'none' : '';
  copy.style.visibility = copyOpacity === 0 && t > 1 ? 'hidden' : '';
  copy.style.transform = `translate(${-e * 90}px, ${W < 820 ? 0 : '-50%'}) translateY(${(1 - easeOutExpo(introText)) * 18}px)`;
  const c = clamp((e - 0.72) / 0.25);
  card.style.opacity = c.toFixed(3);
  card.style.transform = `translate(-50%, -50%) scale(${lerp(0.94, 1, easeOutExpo(c))})`;
  hint.style.opacity = (introText * (1 - clamp(e * 5))).toFixed(3);
  plankHint.style.left = `${box[0]}px`;
  plankHint.style.top = `${box[3] + 14}px`;
  plankHint.style.opacity = (clamp((t - 2.6) / 0.8) * (1 - clamp(e * 5))).toFixed(3);
  nav.classList.toggle('on-wood', e > 0.9 && p < 0.999);
  nav.classList.toggle('solid', p >= 0.999);

  // The hero's grain stops when it is off screen
  if (hero.getBoundingClientRect().bottom < 0) heroWood.stop(); else heroWood.start();
  requestAnimationFrame(renderHero);
}
requestAnimationFrame(renderHero);

// Once the slats are in, an invisible hand passes over the plank: it is alive
if (!reduceMotion) {
  setTimeout(() => {
    const W = plank.clientWidth, H = plank.clientHeight;
    const [L, T, R, B] = heroBox(W, H).map((v, i) => v / (i % 2 ? H : W));
    const x = (f) => L + (R - L) * f, y = (f) => T + (B - T) * f;
    heroWood.gesture([[x(0.55), y(0.08)], [x(0.3), y(0.3)], [x(0.72), y(0.52)], [x(0.36), y(0.74)], [x(0.5), y(0.94)]], 1900);
  }, 1500);
}

/* ---------------- slat reveals on scroll ---------------- */
document.querySelectorAll('.reveal').forEach((el, k) => {
  const wood = new Wood(el.querySelector('canvas'), { seed: 2.1 + k * 1.7 });
  woods.push(wood);
  const n = el.classList.contains('footer-wood') ? 9 : 14;
  let shownAt = null;

  const frame = (now) => {
    const W = el.clientWidth, H = el.clientHeight;
    const t = reduceMotion ? 10 : (now - shownAt) / 1000;
    const q = Array.from({ length: n }, (_, i) => {
      const order = Math.abs(i - (n - 1) / 2);            // from the middle out
      return easeOutExpo(clamp((t - order * 0.07) / 1.1));
    });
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
  }, { threshold: 0.25 }).observe(el.parentElement);  // the element itself is clipped away
});

/* ---------------- scrolling moves the grain a little, and back ---------------- */
const onScroll = () => { for (const w of woods) w.z = scrollY * Wood.SCROLL; };
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------------- copy buttons ---------------- */
document.querySelectorAll('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.dataset.copy); } catch { return; }
    const hintEl = btn.querySelector('.copy-hint') || btn;
    const before = hintEl.textContent;
    hintEl.textContent = 'copied';
    setTimeout(() => { hintEl.textContent = before; }, 1400);
  });
});
