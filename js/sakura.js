// The sakura trees behind the pages, and the petals and leaves that fall from them.
// The trees are painted pictures in img/ (made by tools/sakura/make.mjs).
//   draw()       still picture, for everyone, also with motion off
//   start(gsap)  falling petals and leaves that move away from the cursor or finger; swaying trees
//   show(...)    called after each screen: where the trees stand, and whether all must keep still
import { strongEnough, keepClear } from './paper.js';

const BUSY = 30;          // new petals stop this many seconds after the last move, tap, scroll or new screen
const GROUND = 130;       // height of the ground on pages with a Start button, which stands on it
const LOW = 92;           // on other pages the ground sits this much lower (also in css/app.css)
const WIDE = 1200;        // from this width there is room for a tree in each margin
const isWide = () => innerWidth >= WIDE;
const n = (v) => Math.round(v * 10) / 10;

let far = null, near = null, sky = null, layer = null; // distant trees, big trees, branch, falling petals
let app = null;
const bottomGap = () => parseFloat(getComputedStyle(far).bottom) || 0;
const groundLine = () => innerHeight - bottomGap() - GROUND + (far.classList.contains('high') ? 0 : LOW);
const picture = (src, w, h) => { const im = new Image(); im.alt = ''; im.decoding = 'async'; im.style.width = `${n(w)}px`; im.style.height = `${n(h)}px`; im.src = src; return im; };

export function draw() {
  app = document.getElementById('app');
  const paper = document.querySelector('.paper');
  const make = (cls) => { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); return el; };
  far = make('far-trees'); near = make('trees'); sky = make('sky');
  paper.after(far, near, sky);
  let width = 0, height = 0;
  addEventListener('resize', () => {
    // Ignore the small height changes from a phone's sliding address bar.
    if (innerWidth === width && Math.abs(innerHeight - height) < 120) return;
    width = innerWidth; height = innerHeight; settle(); fit();
  }, { passive: true });
  width = innerWidth; height = innerHeight;
}

// ---------- Trees in the distance: a row on the ground at the foot of every page ----------

function plantFar() {
  const W = far.clientWidth, key = `${W}`;
  if (far.dataset.key === key) return;
  far.dataset.key = key; far.textContent = '';
  // [middle as part of the width, height in px, sinks into the ground by]
  const row = W < 700 ? [[0.1, 104, 2], [0.34, 132, 6], [0.6, 96, 0], [0.88, 124, 4]]
    : [[0.05, 150, 4], [0.17, 190, 10], [0.3, 140, 2], [0.42, 176, 8], [0.55, 150, 4], [0.68, 194, 10], [0.8, 144, 2], [0.94, 180, 8]];
  row.forEach(([x, h, sink], i) => {
    const im = picture('img/sakura-far.webp', h, h);
    im.style.left = `${n(W * x - h / 2)}px`; im.style.bottom = `${GROUND - 6 - sink}px`;
    if (i % 2) im.style.transform = 'scaleX(-1)';
    im.onload = () => im.classList.add('ready');
    far.append(im);
  });
  const bank = document.createElement('div'); bank.className = 'bank'; far.append(bank);
}

// ---------- Big trees ----------

// Computer: a big tree in the right margin and a smaller one on the left, on every page.
// Phone: one tree at the right edge of the home screen, its crown in the empty corner beside the greeting.
// A crown always fades out before it reaches text. Pages without a big tree have a branch by the header.
const PHONE_TREE = { src: 'img/sakura-phone.webp', w: 300, h: 590, trunk: 0.79 };
const WIDE_TREE = { src: 'img/sakura-wide.webp', w: 530, h: 670, trunk: 0.545 };
const saving = () => navigator.connection?.saveData && !navigator.serviceWorker?.controller;

function plantNear() {
  const wide = isWide(), home = app.querySelector('.home:not(.welcome-page)');
  const col = app.getBoundingClientRect(), left = wide ? far.getBoundingClientRect().left : 0;
  let list = [];
  if (!saving() && (wide || home)) {
    let end = wide ? col.right : 0; // where the text without a card ends
    if (home) {
      end = 0;
      const range = document.createRange();
      [...home.children].filter((el) => !el.matches('.card, .start, .spacer, .btn')).forEach((el) => { range.selectNodeContents(el); end = Math.max(end, range.getBoundingClientRect().right); });
    }
    end = Math.ceil(end) + (home ? 10 : 0);
    const foot = groundLine() + 14, room = foot - (wide ? 8 : 46);
    if (wide) {
      const margin = col.left - left;
      list = [{ ...WIDE_TREE, x: Math.min(innerWidth - 70, (col.right + innerWidth) / 2 + 30), size: Math.min(1.15, room / WIDE_TREE.h), from: end },
        { ...WIDE_TREE, flip: true, x: left + margin * 0.42, size: Math.min(0.78, margin / 380, (room * 0.8) / WIDE_TREE.h), to: col.left - 4 }];
    } else if (innerWidth - end >= 100) list = [{ ...PHONE_TREE, x: innerWidth - 42, size: Math.min(1, room / PHONE_TREE.h), from: end }];
  }
  const key = JSON.stringify([list, innerHeight, groundLine()]);
  if (near.dataset.key === key) return;
  near.dataset.key = key; stillTrees(); near.textContent = '';
  const branch = !list.length && !sky.firstChild;
  if (list.length) sky.textContent = '';
  if (branch) { const im = picture('img/sakura-branch.webp', 196, 94.5); im.className = 'branch'; sky.append(im); }
  list.forEach((q) => {
    const holder = document.createElement('div'), w = q.w * q.size, h = q.h * q.size, im = picture(q.src, w, h), root = q.flip ? 1 - q.trunk : q.trunk;
    holder.style.webkitMaskImage = holder.style.maskImage = q.from !== undefined
      ? `linear-gradient(90deg, transparent ${q.from}px, #000 ${q.from + 44}px)` : `linear-gradient(270deg, transparent ${innerWidth - q.to}px, #000 ${innerWidth - q.to + 44}px)`;
    const sway = document.createElement('span'); // this part moves; the picture inside may be mirrored
    sway.style.cssText = `width:${n(w)}px;height:${n(h)}px;left:${n(q.x - w * root)}px;bottom:${n(innerHeight - groundLine() - 14)}px;transform-origin:${root * 100}% 100%`;
    if (q.flip) im.style.transform = 'scaleX(-1)';
    im.onload = () => holder.classList.add('ready');
    sway.append(im); holder.append(sway); near.append(holder);
  });
}

// ---------- Text always comes first ----------

// Text that has no card of its own. The distant trees fade almost away while such text stands on them,
// and petals turn pale as they pass behind it, so small text keeps a contrast of 4.5:1.
let eye = null, texts = [];
const behind = new Set();
function solid(el) {
  for (; el && el !== app; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor;
    if (c !== 'transparent' && !/, 0(\.\d+)?\)$/.test(c)) return true;
  }
  return false;
}
function watchText() {
  eye?.disconnect(); behind.clear();
  const top = groundLine() - (far.clientWidth < 700 ? 132 : 194);
  const pale = (on) => { far.classList.toggle('soft', on); keepClear(on ? top : Infinity); };
  eye = new IntersectionObserver((seen) => {
    seen.forEach((x) => (x.isIntersecting ? behind.add(x.target) : behind.delete(x.target)));
    pale(behind.size > 0);
  }, { rootMargin: `${-Math.max(0, Math.round(top))}px 0px 0px 0px` });
  texts = [...app.querySelectorAll('*')].filter((el) => [...el.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && !solid(el));
  texts.forEach((el) => eye.observe(el));
  if (!texts.length) pale(false);
  measureText();
}
let boxes = []; // the same texts as rectangles on the page
function measureText() {
  const range = document.createRange();
  boxes = [document.querySelector('.brand'), ...texts].map((el) => { range.selectNodeContents(el); const q = range.getBoundingClientRect(); return [q.left - 10, q.top + scrollY - 10, q.right + 10, q.bottom + scrollY + 10]; });
}
const overText = (x, y) => boxes.some((q) => x > q[0] && x < q[2] && y + scrollY > q[1] && y + scrollY < q[3]);

function settle() { plantFar(); plantNear(); watchText(); }

// ---------- Falling petals and leaves ----------

const TILE = 56;          // one square in img/petals.webp: six petals, then two leaves
const REACH = 150;        // how far the cursor is felt, in px
let gsap = null, off = null, pen = null, strip = null;
let bits = [], quiet = false, frame = 0, last = 0, busyUntil = 0, slow = 0, nextAt = 0, scrollAt = 0, time = 0;
const hand = { x: -999, y: -999, vx: 0, vy: 0, at: 0 }; // cursor or finger
const r = (lo, hi) => lo + Math.random() * (hi - lo);
let share = 1;
const most = () => (isWide() ? 80 : 30) * share;

export function start(lib) {
  if (off || !far || !strongEnough()) return;
  gsap = lib;
  layer = document.createElement('canvas'); layer.className = 'falling'; layer.setAttribute('aria-hidden', 'true');
  pen = layer.getContext('2d'); if (!pen) return;
  sky.after(layer);
  strip ||= picture('img/petals.webp', 1, 1);
  fit();
  const listeners = [[window, 'pointermove', onMove], [window, 'pointerdown', onTap], [window, 'scroll', onScroll], [window, 'touchmove', onTouch], [document, 'visibilitychange', () => { if (document.hidden) pause(); else wake(); }]];
  listeners.forEach(([on, type, fn]) => on.addEventListener(type, fn, { passive: true }));
  off = () => listeners.forEach(([on, type, fn]) => on.removeEventListener(type, fn));
}
export function stop() {
  if (!off) return;
  off(); off = null; pause(); bits = []; stillTrees(); layer.remove();
}
function fit() {
  if (!layer || !off && layer.width !== 300) return;
  const scale = Math.min(devicePixelRatio || 1, isWide() ? 2 : 1.5);
  layer.width = innerWidth * scale; layer.height = innerHeight * scale;
  pen.setTransform(scale, 0, 0, scale, 0, 0); layer.dataset.scale = scale;
}
function pause() { cancelAnimationFrame(frame); frame = 0; }
function wake() {
  if (quiet || !off || document.hidden) return;
  busyUntil = performance.now() + BUSY * 1000;
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); swayTrees(); }
}

// A new petal leaves a crown (or the branch, or the top edge). One in four is a leaf.
function drop(x, y, push = 0) {
  if (x === undefined) {
    const crowns = [...near.querySelectorAll('span')].map((el) => el.getBoundingClientRect());
    if (crowns.length && Math.random() < 0.8) {
      const c = crowns[Math.floor(Math.random() * crowns.length)];
      x = r(Math.max(0, c.left), Math.min(innerWidth, c.right)); y = r(c.top + c.height * 0.12, c.top + c.height * 0.45);
    } else { x = r(innerWidth * 0.1, innerWidth * 1.15); y = r(-60, -10); }
  }
  const leaf = Math.random() < 0.25;
  bits.push({ x, y, vx: r(-1, 1) * push, vy: -Math.random() * push, tile: leaf ? 6 + Math.floor(r(0, 2)) : Math.floor(r(0, 6)),
    size: (leaf ? r(17, 25) : r(12, 20)) * (isWide() ? 1.2 : 1), fall: r(34, 62), turn: r(0, 6.3), spin: r(-0.9, 0.9), flip: r(0, 6.3), flap: r(1.1, 2.4), own: r(0, 6.3), seen: push ? 0.6 : 0, pale: 1, rest: r(4, 70), landed: 0 });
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
  if (bits.filter((b) => !b.landed).length < most() + 24) for (let i = 0; i < (isWide() ? 12 : 7); i++) drop(e.clientX + r(-14, 14), e.clientY + r(-14, 14), 150);
  setTimeout(measureText, 350); // a tap may open a list and move the text
  wake();
}
function onScroll() {
  if (quiet) return;
  const by = Math.max(-60, Math.min(60, scrollY - scrollAt)); scrollAt = scrollY;
  bits.forEach((b) => { if (!b.landed) { b.vy -= by * 1.6; b.vx += Math.sin(b.own) * Math.abs(by) * 1.2; } });
  wake();
}

function step(now) {
  frame = requestAnimationFrame(step);
  const passed = now - last; last = now;
  slow = passed > 90 ? slow + 1 : Math.max(0, slow - 0.2);
  // A phone that cannot keep up gets half the petals, then a quarter, and at last the still trees.
  if (slow > 20) { slow = 0; share /= 2; if (share < 0.2) { stop(); return; } bits.length = Math.min(bits.length, Math.round(most())); }
  const dt = Math.min(passed, 50) / 1000, floor = groundLine();
  time += dt;
  if (now < busyUntil && now > nextAt && bits.filter((b) => !b.landed).length < most()) { drop(); nextAt = now + (isWide() ? r(40, 170) : r(120, 420)); }
  const wind = -16 + Math.sin(time * 0.35) * 16 + Math.sin(time * 0.9) * 7;
  const felt = now - hand.at < 900 ? 1 : 0;
  pen.clearRect(0, 0, innerWidth, innerHeight);
  let moving = 0;
  bits = bits.filter((b) => {
    const dx = b.x - hand.x, dy = b.y - hand.y, d = Math.hypot(dx, dy) || 1;
    if (felt && d < REACH) {
      // Pushed away from the cursor, carried along with it, and turned around it a little
      const near = (1 - d / REACH) ** 2, speed = Math.hypot(hand.vx, hand.vy);
      const push = 700 + Math.min(speed, 900);
      b.vx += ((dx / d) * push + hand.vx * 1.6 - (dy / d) * push * 0.35) * near * dt * 2;
      b.vy += ((dy / d) * push + hand.vy * 1.3 + (dx / d) * push * 0.35 - (b.landed ? 260 : 0)) * near * dt * 2;
      b.spin += near * dt * 14 * Math.sign(dx || 1);
      if (b.landed && Math.hypot(b.vx, b.vy) > 40) b.landed = 0; // lying petals are blown up again
    }
    if (!b.landed) {
      const ease = 1 - Math.exp(-dt * 2.1);
      b.vx += (wind + Math.sin(time * b.flap + b.own) * 34 - b.vx) * ease;
      b.vy += (b.fall + Math.cos(time * b.flap * 2 + b.own) * 13 - b.vy) * ease;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.spin += (Math.sign(b.spin) * 0.6 - b.spin) * ease * 0.6;
      b.turn += b.spin * dt; b.flip += b.flap * dt * (1 + Math.hypot(b.vx, b.vy) / 160);
      if (b.y > floor + b.rest) { b.landed = now; b.vx = b.vy = 0; }
      moving++;
    } else if (now - b.landed > 9000) { b.seen -= dt * 0.8; moving++; if (b.seen <= 0) return false; }
    if (b.y > innerHeight + 30 || b.x < -60 || b.x > innerWidth + 160) return false;
    if (!(b.landed && now - b.landed > 9000)) b.seen = Math.min(1, b.seen + dt * 1.6);
    b.pale += ((overText(b.x, b.y) ? 0.2 : 1) - b.pale) * Math.min(1, dt * 9);
    const wide = 0.28 + 0.72 * Math.abs(Math.cos(b.flip)), scale = +layer.dataset.scale;
    pen.setTransform(scale, 0, 0, scale, b.x * scale, b.y * scale); pen.rotate(b.turn); pen.scale(1, b.landed ? 0.5 : wide);
    pen.globalAlpha = b.seen * b.pale;
    if (strip.complete && strip.naturalWidth) pen.drawImage(strip, b.tile * TILE, 0, TILE, TILE, -b.size / 2, -b.size / 2, b.size, b.size);
    return true;
  });
  const scale = +layer.dataset.scale; pen.setTransform(scale, 0, 0, scale, 0, 0); pen.globalAlpha = 1;
  if (now > busyUntil && !moving && !bits.length) { pause(); stillTrees(); }
}

// ---------- The crowns move in the wind and lean away from the cursor (GSAP) ----------

let swaying = null;
function swayTrees() {
  if (swaying || !gsap) return;
  swaying = [...near.querySelectorAll('span')].map((el, i) => ({
    tween: gsap.fromTo(el, { skewX: -0.5 }, { skewX: 0.7, duration: 3.4 + i * 0.8, repeat: -1, yoyo: true, ease: 'sine.inOut' }),
    lean: gsap.quickTo(el, 'rotation', { duration: 1.4, ease: 'power2.out' }), el }));
}
function lean(x) { swaying?.forEach((t) => { const c = t.el.offsetLeft + t.el.offsetWidth / 2, d = c - x; t.lean(Math.abs(d) < 420 ? Math.sign(d) * (1 - Math.abs(d) / 420) * 1.1 : 0); }); }
function stillTrees() {
  swaying?.forEach((t) => { t.tween.kill(); gsap.killTweensOf(t.el); gsap.to(t.el, { skewX: 0, rotation: 0, duration: 1 }); });
  swaying = null;
}

// Called after every screen. Nothing moves behind a question, a word card or a mock exam.
export function show(root, inExam) {
  if (!far) return;
  app = root;
  far.classList.toggle('high', !!app.querySelector('.start'));
  settle();
  quiet = inExam || !!app.querySelector('.question, .trainer');
  if (!off) return;
  if (quiet) { pause(); bits = []; pen.clearRect(0, 0, innerWidth, innerHeight); stillTrees(); return; }
  // The first petals are already in the air when the page opens
  if (!bits.length) for (let i = most() * 0.45; i > 0; i--) drop(r(innerWidth * 0.05, innerWidth), r(0, groundLine() * 0.9));
  scrollAt = scrollY; wake();
  if (!swaying) swayTrees();
}
