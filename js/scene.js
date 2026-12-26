// The Japanese landscape behind the pages: Mount Fuji and the sun, a village with a pagoda,
// cherry trees, and a samurai on the road home. Drawn like a woodblock print, in flat colours.
// Everything grows from one seed (the hills, the snow line, every branch and blossom), so the
// picture is the same on every visit. Colours are in css/app.css (.scene), with a night version.
//   draw()       still picture, for everyone, also with motion off
//   start(gsap)  falling petals, and the samurai walks along the road as the page is scrolled
// The sakura trees of the home screen and the falling petals are painted pictures in img/
// (made by tools/sakura/make.mjs), because blossoms need more detail than flat shapes give.
//   show(...)    called after each screen: where the picture sits, and whether it must keep still
import { strongEnough, keepClear } from './paper.js';

const SEED = 39;
const PETAL_TIME = 30;    // petals stop falling this many seconds after the last scroll, tap or new screen
const LOW = 92;           // on pages without a Start button the picture sits this much lower (also in css/app.css)
const GROUND = 130;       // ground below the road; the Start button stands on it

function seeded(a) { // mulberry32
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const n = (v) => Math.round(v * 10) / 10;
const shape = (cls, d) => `<path class="${cls}" d="${d}"/>`;
const at = (x, y, s, inner) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s * 10) / 10})">${inner}</g>`;

// ---------- Mount Fuji ----------

// Fuji's sides are steep at the top and flatten out: an exponential curve on each side.
function fuji(cx, base, h, rnd) {
  const top = h * 0.085;                              // half the width of the crater
  const wide = (t) => top + h * 0.62 * -Math.log(1 - 0.955 * t); // half width, t = 0 at the top, 1 at the foot
  const side = (dir, to) => Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * to; return [cx + dir * wide(t), base - h * (1 - t)]; });
  const crater = [[cx - top * 0.45, base - h + h * 0.018], [cx + top * 0.1, base - h - h * 0.008], [cx + top * 0.5, base - h + h * 0.014]];
  const line = (pts) => pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
  const body = `M${line([...side(-1, 1).reverse(), ...crater, ...side(1, 1)])}Z`;
  // Snow runs down the gullies in fingers of uneven length
  const low = 0.34, left = side(-1, low), right = side(1, low);
  const from = right.at(-1)[0], to = left.at(-1)[0], teeth = 11;
  const fingers = [];
  for (let i = 1; i < teeth * 2; i++) {
    const x = from + ((to - from) * i) / (teeth * 2);
    const middle = 1 - Math.abs(i / teeth - 1);
    const y = base - h * (1 - low) + (i % 2 ? h * (0.03 + rnd() * 0.13 * (0.4 + middle)) : -h * (0.05 + rnd() * 0.08));
    fingers.push([x, y]);
  }
  const snow = `M${line([...left.slice().reverse(), ...crater, ...right, ...fingers])}Z`;
  // The side away from the sun
  const shade = `M${line([crater[0], [cx - top * 0.2, base - h * 0.8], [cx - h * 0.2, base - h * 0.52], [cx - h * 0.16, base - h * 0.3], [cx - h * 0.5, base], ...side(-1, 1).reverse()])}Z`;
  return shape('s-fuji', body) + shape('s-fuji2', shade) + shape('s-snow', snow);
}

// Hills: a few sine waves with seeded sizes, added together
function ridge(rnd, W, y, tall, long) {
  const waves = [1, 2.1, 3.7].map((f) => [f / long, rnd() * 6.28, tall / f]);
  const h = (x) => y - waves.reduce((sum, [f, p, a]) => sum + Math.sin(x * f + p) * a, 0);
  let d = `M0 ${n(h(0))}`;
  for (let x = 12; x <= W + 12; x += 12) d += `L${x} ${n(h(x))}`;
  return { h, d };
}

// Bands of mist with round ends, as in old picture scrolls
function mist(x, y, w, h) {
  const r = h / 2;
  return `<g class="s-mist"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${h}" rx="${r}"/><rect x="${n(x + w * 0.22)}" y="${n(y - h * 0.8)}" width="${n(w * 0.5)}" height="${h}" rx="${r}"/><rect x="${n(x + w * 0.4)}" y="${n(y + h * 0.8)}" width="${n(w * 0.75)}" height="${h}" rx="${r}"/></g>`;
}

// ---------- Houses (each stands on y = 0, middle at x = 0) ----------

// A tiled roof: a straight ridge, and eaves that bend up at the ends
const roof = (y, half, ridgeHalf, h, up) => `M${-ridgeHalf} ${y - h}H${ridgeHalf}Q${ridgeHalf + (half - ridgeHalf) * 0.35} ${y - h * 0.3} ${half} ${y - up}L${half - 1.5} ${y + 1.5}Q0 ${y - 0.5} ${-half + 1.5} ${y + 1.5}L${-half} ${y - up}Q${-ridgeHalf - (half - ridgeHalf) * 0.35} ${y - h * 0.3} ${-ridgeHalf} ${y - h}Z`;
const box = (cls, x, y, w, h) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const paperDoor = (x, y, w, h) => box('s-light', x, y, w, h) + shape('s-bar', `M${x + w / 2} ${y}v${h}M${x} ${y + h / 3}h${w}M${x} ${y + (h * 2) / 3}h${w}`);
const town = () => box('s-wall', -18, -30, 36, 14) + paperDoor(-12, -28, 10, 9) + paperDoor(2, -28, 10, 9) + shape('s-roof', roof(-29, 25, 15, 11, 3))
  + box('s-wall', -23, -14, 46, 14) + paperDoor(-18, -12, 12, 12) + paperDoor(6, -12, 12, 12) + box('s-wood', -4, -12, 8, 12) + shape('s-roof', roof(-13, 31, 21, 7, 3));
// Farmhouse with a high thatched roof
const farm = () => box('s-wall', -21, -13, 42, 13) + paperDoor(-16, -11, 11, 11) + paperDoor(-3, -11, 11, 11) + box('s-wood', 12, -11, 6, 11)
  + shape('s-thatch', 'M-13 -36H13Q18 -22 30 -12Q0 -9 -30 -12Q-18 -22 -13 -36Z') + shape('s-roof', 'M-15 -39H15L13 -34H-13Z');
const pagoda = () => {
  let out = shape('s-pole', 'M0 -100V-78');
  for (let i = 4; i >= 0; i--) {
    const y = -i * 16, half = 24 - i * 2.4;
    out += box('s-red', -half * 0.5, y - 11, half, 11) + shape('s-bar', `M${-half * 0.17} ${y - 11}v11M${half * 0.17} ${y - 11}v11`) + shape('s-roof', roof(y - 10, half, half * 0.42, 7.5, 3));
  }
  return out + shape('s-pole', 'M-2.5 -97h5M-3 -93h6M-3.5 -89h7');
};
// Shinto gate
const torii = () => shape('s-red', 'M-17 -30Q0 -26 17 -30L16 -26Q0 -22.5 -16 -26ZM-13 -20H13V-17.5H-13ZM-10 -25H-7L-8 0H-11.5ZM7 -25H10L11.5 0H8Z');
const pine = (rnd) => shape('s-trunk', 'M-1 0Q2 -12 -2 -24L0 -24Q4 -12 2 0Z')
  + [[0, -28, 13], [-7, -19, 11], [8, -14, 11]].map(([x, y, r]) => `<ellipse class="s-pine" cx="${n(x + rnd() * 2)}" cy="${y}" rx="${r}" ry="5"/>`).join('');

// ---------- Cherry trees ----------

// A branch splits again and again. Each split turns a little and gets thinner; blossoms sit on the thin ends.
function grow(rnd, x, y, angle, length, width, bend, wood, tips) {
  if (length < 7) { tips.push([x, y]); return; }
  const turn = angle + (rnd() - 0.5) * 0.5;
  const x2 = x + Math.cos(turn) * length, y2 = y + Math.sin(turn) * length;
  wood.push(`<path d="M${n(x)} ${n(y)}Q${n(x + Math.cos(angle) * length * 0.55)} ${n(y + Math.sin(angle) * length * 0.55)} ${n(x2)} ${n(y2)}" stroke-width="${n(width)}"/>`);
  if (width < 2.6) tips.push([x2, y2]);
  const next = turn + bend;
  grow(rnd, x2, y2, next + 0.1 + rnd() * 0.2, length * (0.8 + rnd() * 0.06), width * 0.76, bend, wood, tips);
  if (rnd() < 0.86) grow(rnd, x2, y2, next - 0.4 - rnd() * 0.5, length * (0.5 + rnd() * 0.22), width * 0.56, bend, wood, tips);
}

// A tree in the distance: the crown is many soft round clouds
function tree(rnd, size) {
  let crown = '';
  for (let i = 0; i < 15; i++) {
    const a = rnd() * 6.28, r = Math.sqrt(rnd());
    crown += `<circle class="${i % 3 ? 's-crown' : 's-crown2'}" cx="${n(Math.cos(a) * r * size * 0.62)}" cy="${n(-size * 1.05 + Math.sin(a) * r * size * 0.36)}" r="${n(size * (0.17 + rnd() * 0.13))}"/>`;
  }
  return shape('s-trunk', `M${-size * 0.07} 0Q${size * 0.02} ${-size * 0.4} ${-size * 0.22} ${-size * 0.85}L${-size * 0.14} ${-size * 0.88}Q0 ${-size * 0.6} ${size * 0.03} ${-size * 0.55}Q${size * 0.08} ${-size * 0.75} ${size * 0.24} ${-size * 0.9}L${size * 0.28} ${-size * 0.86}Q${size * 0.08} ${-size * 0.5} ${size * 0.08} 0Z`) + crown;
}

// Five petals, each with the small notch that tells cherry from plum
const PETAL = 'M0 0C-4.6 -2.4 -4.4 -7.6 -1.5 -9.4L0 -8L1.5 -9.4C4.4 -7.6 4.6 -2.4 0 0Z';
const BLOSSOM = `${[0, 72, 144, 216, 288].map((r) => `<path d="${PETAL}" transform="rotate(${r})"/>`).join('')}<circle class="b-heart" r="1.7"/>`;

function branch(W, wide) {
  const rnd = seeded(SEED + 9), wood = [], tips = [];
  const w = wide ? 420 : 236, h = wide ? 250 : 92;
  if (wide) grow(rnd, w + 6, 36, Math.PI * 0.95, 74, 11, -0.09, wood, tips);
  else grow(rnd, w + 6, 6, Math.PI * 0.97, 42, 6.5, 0.0, wood, tips);
  const size = wide ? 1.15 : 0.74;
  const flowers = tips.filter(([x, y]) => x > 8 && y > -4 && y < h).map(([x, y]) => {
    const kind = rnd();
    if (kind < 0.16) return `<circle class="b-bud" cx="${n(x)}" cy="${n(y)}" r="${n(3 * size)}"/>`;
    return `<g class="${kind < 0.55 ? 'b-pale' : 'b-pink'}" transform="translate(${n(x + (rnd() - 0.5) * 6)} ${n(y + (rnd() - 0.5) * 6)}) rotate(${Math.round(rnd() * 72)}) scale(${n(size * (8 + rnd() * 5)) / 10})">${BLOSSOM}</g>`;
  });
  const free = wide ? Math.min(1, ((W - 640) / 2 + 6) / w) : 1; // on a computer it stays in the margin, clear of the text
  return `<svg class="branch" width="${n(w * free)}" height="${n(h * free)}" viewBox="0 0 ${w} ${h}"><g class="b-wood">${wood.join('')}</g>${flowers.join('')}</svg>`;
}

// ---------- The samurai: straw hat, two swords, walking to the right ----------

const SAMURAI = `<svg class="samurai" viewBox="-22 -58 44 60" width="44" height="60"><g class="s-cloth">
  <path class="leg" d="M-5 -24H3L3.5 -5H6V-2H-3.5Z"/><path class="leg" d="M-3 -24H5L4 -5H7V-2H-2.5Z"/>
  <path d="M-6.5 -41Q-1 -45 5 -41Q8.5 -32 6.5 -22H-7.5Q-9 -32 -6.5 -41Z"/><path d="M1 -38Q8 -35 9.5 -28L6 -25.5Q1 -28 -1 -33Z"/></g>
  <path class="s-swords" d="M9 -29L-17 -19M8 -26L-10 -17"/><path class="s-sash" d="M-7.5 -28.5L7 -27V-24.5L-7.700 -25.5Z"/>
  <circle class="s-face" cx="1.5" cy="-45" r="4.2"/><path class="s-hat" d="M-11 -45Q-2 -48 .5 -54Q4 -48 13 -44.5Q2 -42.5 -11 -45Z"/></svg>`;

// ---------- Putting it together ----------

let box$ = null, walker = null, legs = [], sky = null; // elements
let W = 0, H = 0, road = () => 0, home = 0;
const state = { p: 0 };                                  // how far along the road, 0 to 1

export function draw() {
  if (!box$) {
    box$ = document.createElement('div'); box$.className = 'scene';
    sky = document.createElement('div'); sky.className = 'sky';
    [box$, sky].forEach((el) => el.setAttribute('aria-hidden', 'true'));
    document.querySelector('.paper').before(box$); document.querySelector('.paper').after(sky);
    addEventListener('resize', () => { if (Math.abs(box$.clientWidth - W) > 1) paint(); watchText(document.getElementById('app')); plantTrees(document.getElementById('app')); if (off) sway(); }, { passive: true });
  }
  paint();
}

function paint() {
  const rnd = seeded(SEED);
  W = box$.clientWidth;
  const wide = W >= 700, k = wide ? 1.5 : 0.8;            // size of houses and people
  const tall = wide ? Math.min(330, innerHeight * 0.4) : 128;
  H = Math.round(tall + GROUND + (wide ? 60 : 24));
  const line = H - GROUND, cx = W * (wide ? 0.24 : 0.36);
  const far = ridge(rnd, W, line - (wide ? 34 : 16), wide ? 13 : 6, wide ? 190 : 80);
  const near = ridge(rnd, W, line - 2, wide ? 7 : 3, wide ? 260 : 130);
  road = near.h; home = W * (wide ? 0.8 : 0.72);
  const on = (x, s, inner) => at(x, near.h(x) + 2, s, inner);
  const side = (inner) => `<g class="side">${inner}</g>`; // makes room for the painted trees
  let fields = '';
  for (let i = 1; i < 6; i++) fields += `M0 ${n(line + 8 + i * i * 4)}Q${n(W * 0.4)} ${n(line + 2 + i * i * 4.6)} ${W} ${n(line + 10 + i * i * 3.6)}`;
  const village = wide
    ? [on(W * 0.70, k, pine(rnd)), on(W * 0.735, k * 1.25, pagoda()), on(W * 0.79, k, tree(rnd, 40)), on(W * 0.845, k, town()), on(W * 0.9, k, farm()), side(on(W * 0.955, k * 1.2, tree(rnd, 44))), side(on(W * 0.05, k, tree(rnd, 40))), on(W * 0.12, k, torii())]
    : [on(W * 0.68, k * 0.9, pagoda()), on(W * 0.76, k, tree(rnd, 34)), on(W * 0.86, k, town()), side(on(W * 0.985, k, tree(rnd, 38))), on(W * 0.05, k, tree(rnd, 30))];
  box$.style.height = `${H}px`;
  box$.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <circle class="s-sun" cx="${n(cx + tall * 0.62)}" cy="${n(line - tall * 0.82)}" r="${n(tall * 0.17)}"/>
    ${fuji(cx, line, tall, rnd)}
    ${mist(cx - tall * 1.25, line - tall * 0.3, tall * 0.9, wide ? 13 : 7)}${mist(cx + tall * 0.35, line - tall * 0.42, tall * 0.8, wide ? 11 : 6)}
    ${shape('s-far', `${far.d}V${H}H0Z`)}${shape('s-near', `${near.d}V${H}H0Z`)}${shape('s-field', fields)}
    ${village.join('')}</svg>${SAMURAI}`;
  walker = box$.querySelector('.samurai'); legs = [...walker.querySelectorAll('.leg')];
  walker.style.setProperty('--size', wide ? 1.15 : 0.66);
  sky.innerHTML = branch(W, innerWidth >= 1200);
  place();
}

// Puts the samurai on the road. His legs follow the distance, so he never slides.
function place() {
  const from = W * 0.13, x = from + (home - from - 26) * state.p;
  const size = W >= 700 ? 1.15 : 0.66, step = Math.sin((x / size) * 0.22) * 21;
  walker.style.transform = `translate3d(${n(x)}px, ${n(road(x) + 4 - Math.abs(step) * 0.03)}px, 0) scale(${size})`;
  legs[0].setAttribute('transform', `rotate(${n(step)} -1 -24)`); legs[1].setAttribute('transform', `rotate(${n(-step)} 1 -24)`);
}

// ---------- Sakura trees on the home screen ----------

// Computer: a big tree in the right margin and a smaller one on the left. Phone: one tree at the right
// edge, its crown in the empty corner beside the greeting. The crown fades out before it reaches any text.
const PHONE_TREE = { src: 'img/sakura-phone.webp', w: 300, h: 590, trunk: 0.79 };
const WIDE_TREE = { src: 'img/sakura-wide.webp', w: 530, h: 670, trunk: 0.545 };
let trees = null, free = 0; // free: from here to the right edge there is no text
const saving = () => navigator.connection?.saveData && !navigator.serviceWorker?.controller;

function plantTrees(app) {
  const page = app.querySelector('.home');
  const wide = innerWidth >= 1200;
  const old = trees; trees = null; free = 0;
  if (page && !saving() && (wide || !page.matches('.welcome-page'))) {
    const left = box$.getBoundingClientRect().left;
    const col = app.getBoundingClientRect(), range = document.createRange();
    let end = 0; // right end of the text that has no card
    [...page.children].filter((el) => !el.matches('.card, .start, .spacer, .tapword-card, .btn')).forEach((el) => { range.selectNodeContents(el); end = Math.max(end, range.getBoundingClientRect().right); });
    end = Math.ceil(end) + 10;
    // The trunk stands on the hill, and the crown stays on the screen
    const foot = H - GROUND + 14, room = innerHeight - bottomGap() - (H - foot) - (wide ? 8 : 46);
    if (wide || innerWidth - end >= 100) {
      const list = wide
        ? [{ ...WIDE_TREE, x: Math.min(innerWidth - 70, (col.right + innerWidth) / 2 + 30), size: Math.min(1.15, room / WIDE_TREE.h), from: end },
          { ...WIDE_TREE, flip: true, x: left + (col.left - left) * 0.42, size: Math.min(0.72, (col.left - left) / 400, (room * 0.8) / WIDE_TREE.h), to: col.left - 4 }]
        : [{ ...PHONE_TREE, x: innerWidth - 42, size: Math.min(1, room / PHONE_TREE.h), from: end }];
      free = end;
      const key = JSON.stringify([list, innerHeight, H]);
      if (old?.dataset.key === key) { trees = old; return; }
      trees = document.createElement('div'); trees.className = 'trees'; trees.dataset.key = key; trees.setAttribute('aria-hidden', 'true');
      list.forEach((q) => {
        const holder = document.createElement('div'), im = new Image(), w = q.w * q.size, h = q.h * q.size;
        const fade = q.from ? `linear-gradient(90deg, transparent ${q.from}px, #000 ${q.from + 44}px)` : `linear-gradient(270deg, transparent ${innerWidth - q.to}px, #000 ${innerWidth - q.to + 44}px)`;
        holder.style.webkitMaskImage = holder.style.maskImage = fade;
        im.alt = ''; im.decoding = 'async'; im.style.cssText = `width:${n(w)}px;height:${n(h)}px;left:${n(q.x - w * (q.flip ? 1 - q.trunk : q.trunk))}px;bottom:${n(bottomGap() + H - foot)}px;transform-origin:${(q.flip ? 1 - q.trunk : q.trunk) * 100}% 100%`;
        if (q.flip) im.style.scale = '-1 1', im.style.transformOrigin = '50% 100%';
        im.onload = () => { holder.classList.add('ready'); sky.classList.add('has-tree'); box$.classList.add('has-tree'); };
        im.src = q.src; holder.append(im); trees.append(holder);
      });
      sky.before(trees);
    }
  }
  old?.remove();
  if (!trees) [sky, box$].forEach((el) => el.classList.remove('has-tree'));
}

// ---------- Motion ----------

let gsap = null, off = null, petals = [], quiet = false, calmDown = null, blow = null;
const REST = 0.3; // where he waits when the page is at the top
const goal = () => { if (W >= 960 && box$.classList.contains('high')) return 0.1; // beside the Start button, not behind it
  const room = document.documentElement.scrollHeight - innerHeight; return room > 40 ? REST + (1 - REST) * Math.min(1, Math.max(0, scrollY / room)) : 0.55; };
const walk = (seconds) => gsap.to(state, { p: goal(), duration: seconds, ease: 'sine.out', overwrite: true, onUpdate: place });

export function start(lib) {
  if (off || !box$ || !strongEnough()) return;
  gsap = lib;
  const listeners = [['scroll', onScroll], ['pointerdown', gust]];
  listeners.forEach(([type, fn]) => addEventListener(type, fn, { passive: true }));
  off = () => listeners.forEach(([type, fn]) => removeEventListener(type, fn));
  const count = innerWidth >= 1200 ? 26 : 12;
  petals = Array.from({ length: count }, (_, i) => {
    const el = document.createElement('i'); el.className = 'petal';
    el.innerHTML = '<b></b>';
    sky.append(el);
    return { el, tl: null, leaf: i % 5 === 2 };
  });
}

export function stop() {
  if (!off) return;
  off(); off = null; clearTimeout(calmDown); blow?.kill(); gsap.killTweensOf(state);
  clear(); petals.forEach((p) => p.el.remove()); petals = [];
  state.p = REST; place();
}

// One petal: it leaves the branch, sways like a pendulum, turns over, and lands behind the hills.
function drop(p, wait) {
  const r = gsap.utils.random, wide = innerWidth >= 1200;
  // On the home screen they come from the crown and stay beside the text. Leaves are darker than petals,
  // so they fall only there.
  const tree = !!trees, leaf = p.leaf && tree;
  if (p.leaf && !tree) { p.tl = null; return; }
  const time = r(8, 13), x = tree ? r(free + 70, innerWidth + 30) : innerWidth * (wide ? r(0.3, 1) : r(0.25, 1.05));
  const y = tree ? r(innerHeight * 0.08, innerHeight * 0.34) : r(-20, wide ? 90 : 30);
  const drift = tree ? Math.min(r(40, 260), Math.max(0, x - free - 50)) : r(60, wide ? 420 : 190);
  p.el.firstChild.style.backgroundPositionX = `${(100 / 7) * (leaf ? r(6, 7, 1) : r(0, 5, 1))}%`;
  gsap.set(p.el, { x, y, rotation: r(0, 360), rotationY: 0, scale: r(0.75, 1.15) * (wide ? 1.25 : 1) * (leaf ? 1.35 : 1), opacity: 0 });
  p.tl = gsap.timeline({ delay: wait, onComplete: () => { p.tl = null; if (falling) drop(p, r(0, 2)); } })
    .to(p.el, { y: innerHeight - 40, duration: time, ease: 'none' }, 0)
    .to(p.el, { x: x - drift, duration: time, ease: 'none' }, 0)
    .to(p.el.firstChild, { x: r(16, 34), rotation: r(30, 70), duration: time / 5, repeat: 4, yoyo: true, ease: 'sine.inOut' }, 0)
    .to(p.el, { rotationY: 360 * Math.round(r(1, 3)), rotation: '+=120', duration: time, ease: 'none' }, 0)
    .to(p.el, { opacity: 1, duration: 0.8 }, 0).to(p.el, { opacity: 0, duration: 1 }, time - 1);
}

// The crowns move a little in the wind, bending from the foot of the trunk. Only while petals fall.
let swaying = null;
function sway() {
  swaying?.kill(); swaying = null;
  if (!trees || !falling) return;
  swaying = gsap.timeline();
  trees.querySelectorAll('img').forEach((im, i) => swaying.fromTo(im, { skewX: 0 }, { skewX: i ? -0.7 : 0.7, duration: 3.2 + i * 0.7, repeat: 2 * Math.ceil(PETAL_TIME / 6.4) + 1, yoyo: true, ease: 'sine.inOut' }, 0));
}

// Petals fall while someone is here, then let the phone rest.
let falling = false;
function fall() {
  if (quiet || !off) return;
  clearTimeout(calmDown); calmDown = setTimeout(() => { falling = false; }, PETAL_TIME * 1000);
  if (falling) return;
  falling = true;
  petals.forEach((p, i) => { if (!p.tl) drop(p, i * 0.7); });
  sway();
}
function clear() {
  falling = false; clearTimeout(calmDown); swaying?.progress(0).kill(); swaying = null;
  petals.forEach((p) => { p.tl?.kill(); p.tl = null; p.el.style.opacity = 0; });
}

// Scrolling or tapping makes a breath of wind: petals hurry for a moment, then float again.
let windAt = 0;
function gust() {
  if (quiet || performance.now() - windAt < 400) return;
  windAt = performance.now(); fall();
  const wind = { v: 2.6 };
  blow?.kill();
  blow = gsap.to(wind, { v: 1, duration: 1.6, ease: 'power2.out', onUpdate: () => petals.forEach((p) => p.tl?.timeScale(wind.v)) });
}
function onScroll() { if (quiet) return; gust(); walk(0.7); }

// The picture has full colour only where nothing is written on it. When text that has no card of its own
// reaches it, the veil in css/app.css closes, so small text always keeps a contrast of 4.5:1.
let eye = null;
const behind = new Set(); // such texts now over the picture
function solid(el, app) {
  for (; el && el !== app; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor;
    if (c !== 'transparent' && !/, 0(\.\d+)?\)$/.test(c)) return true;
  }
  return false;
}
function watchText(app) {
  eye?.disconnect(); behind.clear();
  const top = innerHeight - bottomGap() - H + (box$.classList.contains('high') ? 0 : LOW) + 24; // the first 24 px are empty sky
  eye = new IntersectionObserver((seen) => {
    seen.forEach((x) => (x.isIntersecting ? behind.add(x.target) : behind.delete(x.target)));
    box$.classList.toggle('soft', behind.size > 0);
    keepClear(behind.size > 0 ? top : Infinity);
  }, { rootMargin: `${-Math.max(0, Math.round(top))}px 0px 0px 0px` });
  const loose = [...app.querySelectorAll('*')].filter((el) => [...el.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && !solid(el, app));
  loose.forEach((el) => eye.observe(el));
  if (!loose.length) { box$.classList.remove('soft'); keepClear(Infinity); }
}
const bottomGap = () => parseFloat(getComputedStyle(box$).bottom) || 0;

// Called after every screen. Nothing moves behind a question, a word card or a mock exam.
export function show(app, inExam, newPlace) {
  if (!box$) return;
  box$.classList.toggle('high', !!app.querySelector('.start'));
  watchText(app); plantTrees(app);
  quiet = inExam || !!app.querySelector('.question, .trainer');
  if (!off) return;
  if (newPlace && !quiet) clear(); // petals of the last screen do not cross the text of this one
  if (quiet) { clear(); blow?.kill(); gsap.killTweensOf(state); return; }
  fall();
  if (newPlace) state.p = Math.max(0, goal() - 0.3);
  walk(newPlace ? 5 : 0.7);
}
state.p = REST;
