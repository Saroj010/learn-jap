// The page background is kanji practice paper (genkō squares, drawn in css/app.css).
// This file makes it answer: squares near the finger or cursor light up and fade,
// a tap sends a small ring through them, and the paper drifts slower than the page.
// Each square hides one brush stroke, one of the eight that every kanji is built from
// (永字八法). A seed decides which, so the same square always shows the same stroke.
// It draws only while something is fading. At rest it uses no processor time at all.
const CELL = 48;
const DRIFT = 0.14;       // the paper moves at 14% of the scroll speed
const REACH = 5;          // how many squares a tap ring travels
const SEED = 8;

// The eight strokes of 永, drawn in a 48 x 48 square: from, bend, to (and a flick where the brush lifts)
const STROKES = [
  [[21, 17], [26, 19], [28, 25]],                 // dot
  [[12, 25], [24, 22], [37, 24]],                 // across
  [[24, 11], [25, 24], [24, 38]],                 // down
  [[25, 11], [26, 25], [25, 36], [19, 32]],       // down with a hook
  [[14, 31], [22, 29], [33, 20]],                 // rising
  [[32, 13], [27, 25], [13, 34]],                 // long sweep to the left
  [[31, 16], [26, 22], [17, 25]],                 // short sweep to the left
  [[14, 14], [22, 27], [37, 35]]                  // sweep to the right
];
// A small seeded hash: no random numbers, so the paper is the same for everyone, every time.
function strokeOf(c, r) {
  let h = (c * 374761393 + r * 668265263 + SEED * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return STROKES[((h ^ (h >>> 16)) >>> 0) % STROKES.length];
}

let layer = null, canvas = null, pen = null;
let cells = new Map();    // "column,row" -> light, 0 to 1
let rings = [];
let frame = 0, last = 0, slow = 0;
let ink = '', quiet = false, off = null, litAt = 0;

// Cheap phones keep the still paper.
export const strongEnough = () => (navigator.deviceMemory || 4) > 2 && (navigator.hardwareConcurrency || 4) > 2;
const isTouch = matchMedia('(pointer: coarse)').matches;
const gap = isTouch ? 30 : 14; // about 30 drawings a second on phones, 60 on computers

export function start(el) {
  if (off || !strongEnough()) return;
  layer = el;
  canvas = document.createElement('canvas');
  pen = canvas.getContext('2d');
  if (!pen) return;
  layer.after(canvas);
  canvas.className = 'paper-light';
  canvas.setAttribute('aria-hidden', 'true');
  fit(); drift();
  const listeners = [[window, 'pointermove', onMove], [window, 'pointerdown', onTap], [window, 'scroll', onScroll], [window, 'resize', fit], [document, 'visibilitychange', onHide]];
  listeners.forEach(([on, type, fn]) => on.addEventListener(type, fn, { passive: true }));
  off = () => listeners.forEach(([on, type, fn]) => on.removeEventListener(type, fn));
}

export function stop() {
  if (!off) return;
  off(); off = null; clear();
  canvas.remove(); layer.style.transform = '';
}

// During a mock exam the paper stays still.
export function rest(on) { quiet = on; if (on && off) clear(); }

// Where text stands on the distant trees (js/sakura.js), no square lights up behind it as well.
let floor = Infinity;
export function keepClear(y) { floor = y; }

function clear() {
  cancelAnimationFrame(frame); frame = 0;
  cells.clear(); rings = [];
  pen.clearRect(0, 0, canvas.width, canvas.height);
}
function onHide() { if (document.hidden) clear(); }

function fit() {
  const scale = Math.min(devicePixelRatio || 1, 1.5);
  // Ignore the small height changes from a phone's sliding address bar.
  if (canvas.width === Math.round(innerWidth * scale) && Math.abs(canvas.height / scale - innerHeight) < 120) return;
  canvas.width = Math.round(innerWidth * scale); canvas.height = Math.round(innerHeight * scale);
  canvas.style.width = `${innerWidth}px`; canvas.style.height = `${innerHeight}px`;
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.lineCap = 'round'; pen.lineJoin = 'round';
}

// Same squares as the CSS paper: it starts half a square off the left edge.
const shift = () => scrollY * DRIFT;
const LEFT = -CELL / 2;
const cellAt = (x, y) => [Math.floor((x - LEFT) / CELL), Math.floor((y + shift()) / CELL)];
function light(c, r, level) {
  if ((r + 1) * CELL - shift() > floor) return;
  const k = `${c},${r}`;
  if (level > (cells.get(k) || 0)) cells.set(k, level);
}

function drift() { layer.style.transform = `translate3d(0, ${-(shift() % CELL)}px, 0)`; }

function onMove(e) {
  if (quiet || e.pointerType === 'touch') return;
  const [c, r] = cellAt(e.clientX, e.clientY);
  light(c, r, 1);
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => light(c + a, r + b, 0.35));
  wake();
}
function onTap(e) {
  if (quiet) return;
  const [c, r] = cellAt(e.clientX, e.clientY);
  rings.push({ c, r, t: performance.now() });
  wake();
}
function onScroll() {
  if (quiet) return;
  drift();
  // Every so often a square near the edge catches the light as the page goes by
  if (Math.abs(scrollY - litAt) > 170) {
    litAt = scrollY;
    const [c, r] = cellAt(Math.random() * innerWidth, innerHeight * (0.15 + Math.random() * 0.6));
    light(c, r, 0.8); light(c + 1, r, 0.3);
    wake();
  }
}

function wake() {
  if (frame) return;
  ink = getComputedStyle(document.documentElement).getPropertyValue('--paper-ink').trim() || '47, 111, 94';
  last = performance.now();
  frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = requestAnimationFrame(draw);
  const passed = now - last;
  if (passed < gap) return;
  last = now;
  // A phone that cannot keep up gets the still paper for the rest of the visit.
  slow = passed > 90 ? slow + 1 : Math.max(0, slow - 0.2);
  if (slow > 8) { stop(); return; }

  rings = rings.filter((ring) => {
    const reach = ((now - ring.t) / 620) * REACH;
    if (reach > REACH) return false;
    for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) {
      if (Math.abs(Math.hypot(a, b) - reach) < 0.55) light(ring.c + a, ring.r + b, 0.75 * (1 - reach / (REACH + 1)));
    }
    return true;
  });

  pen.clearRect(0, 0, innerWidth, innerHeight + 120);
  // These strengths are the most that keeps small grey text above 4.5:1 with a stroke right behind it.
  const fade = Math.pow(0.05, Math.min(passed, 100) / 900); // gone in about a second
  const top = shift();
  cells.forEach((level, k) => {
    const [c, r] = k.split(',').map(Number);
    const x = LEFT + c * CELL, y = r * CELL - top;
    pen.fillStyle = `rgba(${ink}, ${0.05 * level})`;
    pen.fillRect(x + 1, y + 1, CELL - 1, CELL - 1);
    pen.fillStyle = `rgba(${ink}, ${0.12 * level})`;
    pen.fillRect(x, y, CELL, 1); pen.fillRect(x, y, 1, CELL);
    const [from, bend, to, flick] = strokeOf(c, r);
    pen.strokeStyle = `rgba(${ink}, ${0.14 * level})`;
    pen.lineWidth = 2 + 2 * level; // the ink thins as it dries
    pen.beginPath();
    pen.moveTo(x + from[0], y + from[1]);
    pen.quadraticCurveTo(x + bend[0], y + bend[1], x + to[0], y + to[1]);
    if (flick) pen.lineTo(x + flick[0], y + flick[1]);
    pen.stroke();
    if (level * fade < 0.03) cells.delete(k); else cells.set(k, level * fade);
  });
  if (!cells.size && !rings.length) { pen.clearRect(0, 0, innerWidth, innerHeight + 120); cancelAnimationFrame(frame); frame = 0; }
}
