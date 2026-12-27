// Liquid glass: the menu, the Start button and the cards are clear, bend the blossom behind them at
// the rim, and catch the light. The looks are in css/app.css under "Liquid glass".
//   draw()      switches the glass on, if this phone or computer can carry it
//   show(root)  called after each screen: shapes the lenses, moves the drop in the menu
//   plain()     back to solid surfaces, when the pages become slow
// Without glass (weak phones, "reduce transparency" or "more contrast" in the phone's settings) every
// surface stays solid, as before. Questions, word cards and mock exams are always solid: reading comes first.
import { strongEnough } from './paper.js';

const page = document.documentElement;
const solidWanted = ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)', '(forced-colors: active)'].map((q) => matchMedia(q));
const canBlur = CSS.supports('backdrop-filter', 'blur(2px)') || CSS.supports('-webkit-backdrop-filter', 'blur(2px)');
// Only Chrome, Edge and Samsung Internet can bend a background. Safari and Firefox show the glass without the bend.
const canBend = !!navigator.userAgentData?.brands.some((b) => b.brand === 'Chromium');
const mouse = matchMedia('(hover: hover) and (pointer: fine)');

const RIM = 34;           // how wide the bending rim is, in px
const BEND = 74;          // how far the rim bends, in px
const LARGEST = 900;      // taller sheets get no lens: the picture for it would be too big
let defs = null, app = null, tabs = null, drop = null, slow = false;
let whole = null;         // watches which parts are fully on the screen: Chrome bends a cut-off part in the wrong places
const lenses = new Map(); // "width x height x corner" -> name of the filter

export function draw() {
  app = document.getElementById('app'); tabs = document.querySelector('.tabbar');
  drop = document.createElement('i'); drop.className = 'drop'; drop.setAttribute('aria-hidden', 'true'); tabs.prepend(drop);
  const box = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  box.setAttribute('class', 'sprite'); box.setAttribute('aria-hidden', 'true');
  defs = box; document.body.append(box);
  solidWanted.forEach((q) => q.addEventListener?.('change', choose));
  let wait = 0;
  addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => show(app), 200); }, { passive: true });
  addEventListener('pointermove', shine, { passive: true });
  choose();
}

function choose() {
  const on = canBlur && !slow && strongEnough() && !solidWanted.some((q) => q.matches);
  if (on) page.dataset.glass = 'on'; else delete page.dataset.glass;
  if (app) show(app);
}
export function plain() { slow = true; choose(); }

export function show(root) {
  if (!drop) return;
  app = root;
  // Solid cards where somebody reads and answers
  page.toggleAttribute('data-reading', !!app.querySelector('.question, .trainer'));
  moveDrop();
  if (!canBend || !page.dataset.glass) return;
  // On phones only the menu bends the light, because every lens costs battery
  const parts = [tabs, ...(mouse.matches ? document.querySelectorAll('.gear, #app > .card, #app > * > .card, #app > .list, #app > * > .list, .start') : [])];
  whole?.disconnect();
  whole = new IntersectionObserver((list) => list.forEach(({ target: el, intersectionRatio }) => {
    const name = intersectionRatio > 0.99 && lensFor(el);
    if (name) el.style.setProperty('--lens', `url(#${name})`); else el.style.removeProperty('--lens');
  }), { threshold: [0.99, 1] });
  parts.forEach((el) => whole.observe(el));
}

// ---------- The lens ----------

// A picture of how far each point is moved: red is sideways, green is up and down, grey (128) stays.
// Only the rim moves, most at the very edge, as in a thick drop of glass.
function lensFor(el) {
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
  if (!w || !h || h > LARGEST) return '';
  const corner = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  const key = [w, h, corner].join('x');
  if (lenses.has(key)) return lenses.get(key);
  if (lenses.size > 40) { lenses.clear(); defs.replaceChildren(); }
  const k = 0.5, c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const pen = c.getContext('2d'), im = pen.createImageData(c.width, c.height), rim = Math.min(RIM, h / 2.4);
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    // Distance to the edge of the rounded shape, and which way the edge is
    const px = (x + 0.5) / k - w / 2, py = (y + 0.5) / k - h / 2;
    const qx = Math.abs(px) - w / 2 + corner, qy = Math.abs(py) - h / 2 + corner;
    let nx, ny, inside;
    if (qx > 0 && qy > 0) { const d = Math.hypot(qx, qy) || 1; nx = qx / d; ny = qy / d; inside = corner - d; }
    else if (qx > qy) { nx = 1; ny = 0; inside = corner - qx; } else { nx = 0; ny = 1; inside = corner - qy; }
    const t = Math.max(0, 1 - Math.max(0, inside) / rim), bend = t * t * (1.6 - 0.6 * t);
    im.data[i] = 128 - nx * Math.sign(px) * bend * 127; im.data[i + 1] = 128 - ny * Math.sign(py) * bend * 127; im.data[i + 2] = 128; im.data[i + 3] = 255;
  }
  pen.putImageData(im, 0, 0);
  const name = `lens-${key.replaceAll('.', '_')}`;
  defs.insertAdjacentHTML('beforeend', `<filter id="${name}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${BEND}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
  lenses.set(key, name);
  return name;
}

// ---------- Light and movement ----------

// The drop behind the chosen part of the menu flows to the next one: its front edge is faster than its back.
function moveDrop() {
  const on = tabs.querySelector('a.on');
  if (!on || !on.offsetWidth) { drop.style.opacity = 0; return; }
  const beside = getComputedStyle(tabs).gridTemplateColumns.split(' ').length > 1; // the phone's menu: parts next to each other
  const side = beside ? 1 : 0, edge = beside ? 5 : 0; // wide enough that its bright rim stays clear of the longest word
  const to = { left: on.offsetLeft + side, top: on.offsetTop + edge, right: tabs.clientWidth - on.offsetLeft - on.offsetWidth + side, bottom: tabs.clientHeight - on.offsetTop - on.offsetHeight + edge };
  drop.classList.toggle('ahead', to.left > (parseFloat(drop.style.left) || 0) || to.top > (parseFloat(drop.style.top) || 0));
  Object.entries(to).forEach(([side, v]) => { drop.style[side] = `${v}px`; });
  drop.style.opacity = 1;
}

// A soft light on the glass under the mouse
let lit = null;
function shine(e) {
  if (e.pointerType !== 'mouse' || !page.dataset.glass || page.dataset.motion === 'off') return;
  const el = e.target.closest?.('.card, .list, .tabbar, .start, .gear') || null;
  if (lit && lit !== el) lit.style.removeProperty('--light');
  lit = el; if (!el) return;
  const q = el.getBoundingClientRect();
  el.style.setProperty('--light', `radial-gradient(circle 190px at ${Math.round(e.clientX - q.left)}px ${Math.round(e.clientY - q.top)}px, var(--glass-light), transparent)`);
}
