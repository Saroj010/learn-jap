// The blossom branches in the corner of every page, and the petals and leaves that drift from them.
// The branches (img/sakura.webp, and sakura-night.webp for the dark theme) are cut from the owner's cherry tree video by tools/sakura/cut.py.
//   draw()       still picture, for everyone, also with motion off
//   start(gsap)  petals and leaves that move away from the cursor or finger; swaying branches
//   show(...)    called after each screen: how large the branches are, and whether all must keep still
import { strongEnough } from './paper.js';

const BUSY = 30;          // new petals stop this many seconds after the last move, tap, scroll or new screen
const isWide = () => innerWidth >= 900;
const n = (v) => Math.round(v * 10) / 10;

let sky = null, layer = null; // the branches, the falling petals
let app = null;

export function draw() {
  app = document.getElementById('app');
  sky = document.createElement('div'); sky.className = 'sky'; sky.setAttribute('aria-hidden', 'true');
  document.querySelector('.paper').after(sky);
  new MutationObserver(() => { if (sky.firstChild) hang(); }).observe(document.documentElement, { attributeFilter: ['data-theme'] }); // day or night picture
  if (window.ResizeObserver) new ResizeObserver(() => { if (sky.firstChild) settle(); }).observe(app); // a list was opened, text moved
  let width = innerWidth, height = innerHeight;
  addEventListener('resize', () => {
    // Ignore the small height changes from a phone's sliding address bar.
    if (innerWidth === width && Math.abs(innerHeight - height) < 120) return;
    width = innerWidth; height = innerHeight; settle(); fit();
  }, { passive: true });
}

// ---------- The branches ----------

// They reach in from the top right corner and scroll away with the page, so the rest stays empty.
// On a computer they fade out beside the text. On a phone they are wider than the screen, and thin out
// to a breath of colour around each text.
const SHAPE = 840 / 1170; // height of the picture for each px of width
const FADE = 120;
const BREATH = 0.08;      // what is left of the branches behind text on a phone

function hang() {
  const wide = isWide(), src = document.documentElement.dataset.theme === 'dark' ? 'img/sakura-night.webp' : 'img/sakura.webp';
  let w = wide ? 0 : Math.min(860, innerWidth * 1.5), end = 0;
  if (wide) for (const size of [1, 0.85, 0.7, 0.58, 0.48, 0.4]) {
    w = Math.min(760, innerWidth * 0.5) * size;
    end = Math.max(0, ...boxes.filter((q) => q[1] < w * SHAPE).map((q) => q[2]));
    if (innerWidth - end > w * 0.46) break;
  }
  const h = w * SHAPE + 20, close = boxes.filter((q) => q[1] < h && q[2] > innerWidth - w);
  const key = [n(w), innerWidth, src, ...(wide ? [n(end)] : close.flat().map(Math.round))].join();
  if (sky.dataset.key === key) return;
  sky.dataset.key = key;
  let im = sky.querySelector('img');
  if (!im) {
    const sway = document.createElement('span'); // this part moves
    im = new Image(); im.alt = ''; im.decoding = 'async';
    im.onload = () => sky.classList.add('ready');
    sway.append(im); sky.append(sway);
  }
  const over = Math.max(0, end - (innerWidth - w)), out = Math.min(w * 0.16, Math.max(0, over - FADE * 0.35));
  if (im.getAttribute('src') !== src) im.src = src;
  im.style.width = `${n(w)}px`; im.style.height = `${n(w * SHAPE)}px`;
  im.parentElement.style.right = `${n(-8 - out)}px`;
  sky.style.height = `${n(h)}px`;
  sky.style.webkitMaskImage = sky.style.maskImage = !wide ? clearing(close, h) : over ? `linear-gradient(90deg, transparent ${n(end)}px, #000 ${n(end + FADE)}px)` : 'none';
  sky.style.webkitMaskSize = sky.style.maskSize = '100% 100%';
}

// A small soft mask. On each line it opens to the right of the text there, and the edge swings gently
// from one text to the next, so no text leaves a box-shaped hole.
function clearing(texts, h) {
  const c = document.createElement('canvas'), k = 0.25, RIM = 80;
  c.width = Math.ceil(innerWidth * k); c.height = Math.ceil(h * k);
  const g = c.getContext('2d'), px = g.createImageData(c.width, c.height);
  for (let y = 0, i = 3; y < c.height; y++) {
    const row = (y + 0.5) / k;
    const edge = Math.max(-RIM, ...texts.map((q) => { const away = Math.max(0, q[1] - row, row - q[3]); return q[2] - away * away / (away + 40) * 1.5; }));
    for (let x = 0; x < c.width; x++, i += 4) {
      const d = Math.max(0, Math.min(1, ((x + 0.5) / k - edge) / RIM));
      px.data[i] = 255 * (BREATH + (1 - BREATH) * d * d * (3 - 2 * d));
    }
  }
  g.putImageData(px, 0, 0);
  return `url(${c.toDataURL()})`;
}

// ---------- Text always comes first ----------

// Text that has no card of its own. The branches fade before it, and petals turn pale as they pass
// behind it, so small text keeps a contrast of 4.5:1.
let texts = [];
let boxes = []; // these texts as rectangles on the page: left, top, right, bottom
function solid(el) {
  for (; el && el !== app; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor;
    if (c !== 'transparent' && !/, 0(\.\d+)?\)$/.test(c)) return true;
  }
  return false;
}
function measureText() {
  const range = document.createRange();
  boxes = [document.querySelector('.brand'), ...texts].map((el) => { range.selectNodeContents(el); const q = range.getBoundingClientRect(); return [q.left - 10, q.top + scrollY - 10, q.right + 10, q.bottom + scrollY + 10]; });
}
const overText = (x, y) => boxes.some((q) => x > q[0] && x < q[2] && y + scrollY > q[1] && y + scrollY < q[3]);

function settle() {
  texts = [...app.querySelectorAll('*')].filter((el) => [...el.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && !solid(el));
  measureText(); hang();
}

// ---------- Falling petals and leaves ----------

const TILE = 56;          // one square in img/petals.webp: six petals, then two leaves
const REACH = 150;        // how far the cursor is felt, in px
let gsap = null, off = null, pen = null, strip = null;
let bits = [], quiet = false, frame = 0, last = 0, busyUntil = 0, slow = 0, nextAt = 0, scrollAt = 0, time = 0;
const hand = { x: -999, y: -999, vx: 0, vy: 0, at: 0 }; // cursor or finger
const r = (lo, hi) => lo + Math.random() * (hi - lo);
let share = 1;
const most = () => (isWide() ? 44 : 18) * share;

export function start(lib) {
  if (off || !sky || !strongEnough()) return;
  gsap = lib;
  layer = document.createElement('canvas'); layer.className = 'falling'; layer.setAttribute('aria-hidden', 'true');
  pen = layer.getContext('2d'); if (!pen) return;
  sky.after(layer);
  if (!strip) { strip = new Image(); strip.src = 'img/petals.webp'; }
  fit();
  const listeners = [[window, 'pointermove', onMove], [window, 'pointerdown', onTap], [window, 'scroll', onScroll], [window, 'touchmove', onTouch], [document, 'visibilitychange', () => { if (document.hidden) pause(); else wake(); }]];
  listeners.forEach(([on, type, fn]) => on.addEventListener(type, fn, { passive: true }));
  off = () => listeners.forEach(([on, type, fn]) => on.removeEventListener(type, fn));
}
export function stop() {
  if (!off) return;
  off(); off = null; pause(); bits = []; stillBranches(); layer.remove();
}
function fit() {
  if (!off && layer?.isConnected !== true) return;
  const scale = Math.min(devicePixelRatio || 1, isWide() ? 2 : 1.5);
  layer.width = innerWidth * scale; layer.height = innerHeight * scale;
  pen.setTransform(scale, 0, 0, scale, 0, 0); layer.dataset.scale = scale;
}
function pause() { cancelAnimationFrame(frame); frame = 0; }
function wake() {
  if (quiet || !off || document.hidden) return;
  busyUntil = performance.now() + BUSY * 1000;
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); swayBranches(); }
}

// A new petal leaves the branches or the top edge. One in six is a leaf. A few petals are close to
// the eye: large, soft and quick, as in the video.
function drop(x, y, push = 0) {
  if (x === undefined) {
    const c = sky.firstChild.getBoundingClientRect();
    if (c.bottom > 60 && Math.random() < 0.55) { x = r(c.left + c.width * 0.15, innerWidth); y = r(c.top + c.height * 0.15, c.top + c.height * 0.6); }
    else { x = r(innerWidth * 0.1, innerWidth * 1.15); y = r(-60, -10); }
  }
  const leaf = Math.random() < 0.17, close = !leaf && !push && Math.random() < 0.13;
  bits.push({ x, y, vx: r(-1, 1) * push, vy: -Math.random() * push, tile: leaf ? 6 + Math.floor(r(0, 2)) : Math.floor(r(0, 6)),
    size: (close ? r(30, 42) : leaf ? r(15, 21) : r(9, 17)) * (isWide() ? 1.2 : 1), full: close ? 0.55 : 1, fall: close ? r(70, 96) : r(26, 52),
    turn: r(0, 6.3), spin: r(-0.9, 0.9), flip: r(0, 6.3), flap: r(1.1, 2.4), own: r(0, 6.3), seen: push ? 0.6 : 0, pale: 1 });
}

function onMove(e) {
  if (quiet || e.pointerType === 'touch') return;
  follow(e.clientX, e.clientY); lean(e.clientX); wake();
}
function onTouch(e) { if (!quiet && e.touches[0]) { follow(e.touches[0].clientX, e.touches[0].clientY); wake(); } }
function follow(x, y) {
  const now = performance.now(), dt = Math.max(8, now - hand.at) / 1000;
  if (now - hand.at < 120) { hand.vx = Math.max(-1400, Math.min(1400, (x - hand.x) / dt)); hand.vy = Math.max(-1400, Math.min(1400, (y - hand.y) / dt)); } else hand.vx = hand.vy = 0;
  hand.x = x; hand.y = y; hand.at = now;
}
// A tap shakes a handful of petals loose
function onTap(e) {
  if (quiet) return;
  follow(e.clientX, e.clientY);
  if (bits.length < most() + 24) for (let i = 0; i < (isWide() ? 12 : 7); i++) drop(e.clientX + r(-14, 14), e.clientY + r(-14, 14), 150);
  setTimeout(measureText, 350); // a tap may open a list and move the text
  wake();
}
function onScroll() {
  if (quiet) return;
  const by = Math.max(-60, Math.min(60, scrollY - scrollAt)); scrollAt = scrollY;
  bits.forEach((b) => { b.vy -= by * 1.6; b.vx += Math.sin(b.own) * Math.abs(by) * 1.2; });
  wake();
}

function step(now) {
  frame = requestAnimationFrame(step);
  const passed = now - last; last = now;
  slow = passed > 90 ? slow + 1 : Math.max(0, slow - 0.2);
  // A phone that cannot keep up gets half the petals, then a quarter, and at last the still branches.
  if (slow > 20) { slow = 0; share /= 2; if (share < 0.2) { stop(); return; } bits.length = Math.min(bits.length, Math.round(most())); }
  const dt = Math.min(passed, 50) / 1000;
  time += dt;
  if (now < busyUntil && now > nextAt && bits.length < most()) { drop(); nextAt = now + (isWide() ? r(90, 320) : r(250, 700)); }
  const wind = -16 + Math.sin(time * 0.35) * 16 + Math.sin(time * 0.9) * 7;
  const felt = now - hand.at < 900, scale = +layer.dataset.scale;
  pen.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => {
    const dx = b.x - hand.x, dy = b.y - hand.y, d = Math.hypot(dx, dy) || 1;
    if (felt && d < REACH) {
      // Pushed away from the cursor, carried along with it, and turned around it a little
      const force = (1 - d / REACH) ** 2, push = 700 + Math.min(Math.hypot(hand.vx, hand.vy), 900);
      b.vx += ((dx / d) * push + hand.vx * 1.6 - (dy / d) * push * 0.35) * force * dt * 2;
      b.vy += ((dy / d) * push + hand.vy * 1.3 + (dx / d) * push * 0.35) * force * dt * 2;
      b.spin += force * dt * 14 * Math.sign(dx || 1);
    }
    const ease = 1 - Math.exp(-dt * 2.1);
    b.vx += (wind + Math.sin(time * b.flap + b.own) * 34 - b.vx) * ease;
    b.vy += (b.fall + Math.cos(time * b.flap * 2 + b.own) * 13 - b.vy) * ease;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.spin += (Math.sign(b.spin) * 0.6 - b.spin) * ease * 0.6;
    b.turn += b.spin * dt; b.flip += b.flap * dt * (1 + Math.hypot(b.vx, b.vy) / 160);
    if (b.y > innerHeight + 30 || b.x < -60 || b.x > innerWidth + 160) return false;
    b.seen = Math.min(1, b.seen + dt * 1.6);
    b.pale += ((overText(b.x, b.y) ? 0.2 : 1) - b.pale) * Math.min(1, dt * 9);
    pen.setTransform(scale, 0, 0, scale, b.x * scale, b.y * scale); pen.rotate(b.turn); pen.scale(1, 0.28 + 0.72 * Math.abs(Math.cos(b.flip)));
    pen.globalAlpha = b.seen * Math.min(b.pale, b.full);
    if (strip.complete && strip.naturalWidth) pen.drawImage(strip, b.tile * TILE, 0, TILE, TILE, -b.size / 2, -b.size / 2, b.size, b.size);
    return true;
  });
  pen.setTransform(scale, 0, 0, scale, 0, 0); pen.globalAlpha = 1;
  if (now > busyUntil && !bits.length) { pause(); stillBranches(); }
}

// ---------- The branches move in the wind and lean away from the cursor (GSAP) ----------

let swaying = null;
function swayBranches() {
  if (swaying || !gsap) return;
  const el = sky.firstChild;
  swaying = { el, tween: gsap.fromTo(el, { skewY: -0.35 }, { skewY: 0.6, duration: 4.2, repeat: -1, yoyo: true, ease: 'sine.inOut' }),
    lean: gsap.quickTo(el, 'rotation', { duration: 1.6, ease: 'power2.out' }) };
}
function lean(x) {
  if (!swaying) return;
  const w = swaying.el.offsetWidth, d = Math.abs(innerWidth - w / 2 - x);
  swaying.lean(d < w ? (1 - d / w) * 1.2 : 0);
}
function stillBranches() {
  if (!swaying) return;
  swaying.tween.kill(); gsap.killTweensOf(swaying.el); gsap.to(swaying.el, { skewY: 0, rotation: 0, duration: 1 });
  swaying = null;
}

// Called after every screen. Nothing moves behind a question, a word card or a mock exam.
export function show(root, inExam) {
  if (!sky) return;
  app = root; settle();
  quiet = inExam || !!app.querySelector('.question, .trainer');
  if (!off) return;
  if (quiet) { pause(); bits = []; pen.clearRect(0, 0, innerWidth, innerHeight); stillBranches(); return; }
  // The first petals are already in the air when the page opens
  if (!bits.length) for (let i = most() * 0.45; i > 0; i--) drop(r(innerWidth * 0.05, innerWidth), r(0, innerHeight * 0.9));
  scrollAt = scrollY; wake();
  if (!swaying) swayBranches();
}
