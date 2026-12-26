// All movement on the site, made with GSAP and ScrollTrigger (vendor/).
// Rules: the page is always complete without this file. It loads last, never hides
// anything the learner can already see, stays off during mock exams, and is off when
// the phone asks for less motion or the learner turns it off in Settings.
const EASE = 'power2.out';
const DONE = 'transform,opacity';
let gsap = null;
let ScrollTrigger = null;
let ctx = null;      // animations of the screen now shown
let allowed = () => false;
let resizeWatch = null;
let lastHash = null; // address of the screen now shown

const script = (src) => new Promise((ok, bad) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { s.remove(); bad(new Error(src)); };
  document.head.append(s);
});

export async function load(isAllowed) {
  allowed = isAllowed;
  await script('vendor/gsap.min.js');
  await script('vendor/ScrollTrigger.min.js');
  gsap = window.gsap; ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);
  // Do not call ScrollTrigger.config() here: in 3.15.1 it loses track of its own timer, which
  // then runs for ever. Ignoring the sliding address bar is already the default on phones.
  ScrollTrigger.addEventListener('scrollEnd', rest);
  ctx = gsap.context(() => {});
}

// ScrollTrigger asks the phone for a new frame 60 times a second for as long as it is
// switched on, which uses battery. So it is on only while something still waits for a scroll.
let watching = true;
function watchScroll() { if (!watching) { watching = true; ScrollTrigger.enable(); } }
function rest() { if (watching && !ScrollTrigger.getAll().length) { watching = false; ScrollTrigger.disable(); } }

export function stop() {
  resizeWatch?.disconnect();
  waiting.forEach((eye) => eye.disconnect()); waiting = [];
  if (!ctx) return;
  ctx.revert();
  ctx = gsap.context(() => {});
}

// Motion is a decoration: if anything goes wrong, show the plain page and carry on.
function safely(fn) {
  if (!gsap || !allowed()) return;
  try { ctx.add(fn); } catch (e) { console.warn('[motion]', e); stop(); }
}

const all = (sel, root) => [...root.querySelectorAll(sel)];
const belowFold = (el) => el.getBoundingClientRect().top > innerHeight * 0.95;
// Which card, question or step is on the page: a new one slides in, the same one does not.
const contentKey = (app) => [app.querySelector('[data-qid]')?.dataset.qid, app.querySelector('.trainer')?.dataset.id, app.querySelector('h1')?.textContent].join('|');
const barPart = (b) => parseFloat(b.style.width) || 0;

// Call just before the page is redrawn: remembers what was there and stops its motion.
export function before(app) {
  stop();
  return {
    key: contentKey(app), hash: lastHash,
    bar: app.querySelector('.bar i') ? barPart(app.querySelector('.bar i')) : null,
    days: Object.fromEntries(all('[data-day]', app).map((d) => [d.dataset.day, d.className])),
    answered: !!app.querySelector('.feedback')
  };
}

// Call right after the page is redrawn.
export function after(app, was, screen, inExam) {
  lastHash = location.hash;
  if (inExam) { if (gsap) rest(); return; }
  safely(() => {
    const samePlace = was.hash === location.hash;
    if (samePlace && contentKey(app) === was.key) sameScreen(app, was);
    else newScreen(app, was, screen, samePlace);
    watchHeight(app);
    rest();
  });
}

// The library has just arrived and the first screen is already being read:
// only touch what is still below the edge of the screen.
export function firstScreen(app, screen, inExam) {
  lastHash = location.hash;
  if (inExam) { if (gsap) rest(); return; }
  safely(() => {
    if (app.querySelector('.welcome-page')) welcome(app);
    else reveals(app, screen);
    watchHeight(app);
    rest();
  });
}

// Opening "translate" or a list moves everything under it, so measure again.
function watchHeight(app) {
  let first = true;
  resizeWatch = new ResizeObserver(() => { if (first) { first = false; return; } if (watching) ScrollTrigger.refresh(); });
  resizeWatch.observe(app);
}

// ---------- Every screen ----------

function newScreen(app, was, screen, samePlace) {
  const card = app.querySelector('.finish');
  if (card) return finish(app, card);
  const root = app.children.length === 1 ? app.firstElementChild : app;
  if (samePlace) {
    // Next card, next question, next setup step: come in from the side, like turning a page.
    const page = app.querySelector('.question, .trainer') || app.querySelector('.choices');
    if (page) gsap.from(page, { x: 24, opacity: 0, duration: 0.28, ease: EASE, clearProps: DONE });
    moveBar(app, was);
  } else {
    // The Start button never moves: it is always ready for the thumb.
    const seen = [...root.children].filter((el) => !el.matches('.start, .spacer') && !belowFold(el)).slice(0, 8);
    gsap.from(seen, { y: 14, opacity: 0, duration: 0.32, ease: EASE, stagger: 0.04, clearProps: DONE });
    weekPop(app);
  }
  if (app.querySelector('.welcome-page')) welcome(app);
  else reveals(app, screen);
}

function sameScreen(app, was) {
  // A rest day was switched on or off
  const day = all('[data-day]', app).find((d) => was.days[d.dataset.day] !== undefined && was.days[d.dataset.day] !== d.className);
  if (day) gsap.from(day.querySelector('b'), { scale: 0.6, duration: 0.45, ease: 'back.out(2)', clearProps: 'transform' });
  moveBar(app, was);
  if (!was.answered && app.querySelector('.feedback')) answered(app);
}

function moveBar(app, was) {
  const bar = app.querySelector('.bar i');
  const now = bar && barPart(bar);
  if (!now || was.bar === null || was.bar === now) return;
  gsap.from(bar, { scaleX: was.bar / now, transformOrigin: '0 50%', duration: 0.45, ease: EASE, clearProps: 'transform' });
}

// The right answer gives a small nod, then the explanation follows line by line.
// A wrong answer gets no shake: the eye is led to the right one instead.
function answered(app) {
  const tl = gsap.timeline({ defaults: { ease: EASE } });
  const right = app.querySelector('.option.right');
  if (right) tl.to(right, { scale: 1.025, duration: 0.14 }).to(right, { scale: 1, duration: 0.3, clearProps: 'transform' });
  tl.from([...app.querySelector('.feedback').children].slice(0, 8), { y: 10, opacity: 0, duration: 0.28, stagger: 0.05, clearProps: DONE }, 0.12);
}

// Meaning shown on a word card
export function reveal(app) {
  safely(() => {
    const box = app.querySelector('.reveal');
    if (!box) return;
    const tl = gsap.timeline({ defaults: { ease: EASE } });
    const right = app.querySelector('.option.right');
    if (right) tl.to(right, { scale: 1.025, duration: 0.14 }).to(right, { scale: 1, duration: 0.3, clearProps: 'transform' });
    tl.from([...box.children], { y: 10, opacity: 0, duration: 0.28, stagger: 0.05, clearProps: DONE }, 0);
  });
}

function weekPop(app) {
  const done = all('.day.ok b, .day.rest b', app).filter((b) => !belowFold(b));
  if (done.length) gsap.from(done, { scale: 0, duration: 0.45, ease: 'back.out(1.8)', stagger: 0.07, delay: 0.2, clearProps: 'transform' });
}

// ---------- End of a session ----------

function finish(app, card) {
  const tl = gsap.timeline({ defaults: { ease: EASE } });
  const leaf = card.querySelector('.big-emoji');
  if (leaf) tl.from(leaf, { scale: 0, rotation: -25, transformOrigin: '50% 100%', duration: 0.7, ease: 'back.out(1.7)', clearProps: 'transform' }).call(petals, [card], 0.25);
  tl.from([...card.children].filter((el) => el !== leaf), { y: 12, opacity: 0, duration: 0.35, stagger: 0.08, clearProps: DONE }, 0.25);
  const rest = [...app.children].filter((el) => el !== card && !el.contains(card) && el.getBoundingClientRect().top > card.getBoundingClientRect().top);
  const seen = rest.filter((el) => !belowFold(el));
  if (seen.length) tl.from(seen, { y: 16, opacity: 0, duration: 0.35, stagger: 0.1, clearProps: DONE }, 0.6);
  riseIn(rest.filter(belowFold));
}

function petals(card) {
  const box = document.createElement('div');
  box.className = 'petals'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<i></i>'.repeat(9);
  card.append(box);
  const tl = gsap.timeline({ onComplete: () => box.remove() });
  [...box.children].forEach((p, i) => {
    const time = gsap.utils.random(2.2, 3.4);
    gsap.set(p, { left: `${6 + i * 11}%`, rotation: gsap.utils.random(0, 360), opacity: 0 });
    tl.to(p, { y: card.offsetHeight, rotation: '+=160', duration: time, ease: 'none' }, i * 0.12)
      .to(p, { x: gsap.utils.random(-30, 30), duration: time / 2, yoyo: true, repeat: 1, ease: 'sine.inOut' }, '<')
      .to(p, { opacity: 0.85, duration: 0.3 }, '<')
      .to(p, { opacity: 0, duration: 0.6 }, i * 0.12 + time - 0.6);
  });
}

// ---------- Long pages: parts rise in as they are reached ----------

const LONG = ['progress', 'exam', 'mock', 'plan', 'work', 'learn', 'practice', 'settings', 'account', 'privacy', 'words', 'wordset', 'group'];

// Simple one-time reveals wait with the browser's own IntersectionObserver, which costs nothing
// while the page is still. ScrollTrigger is kept for motion that follows the scroll itself.
let waiting = [];
function whenSeen(items, margin, show) {
  const eye = new IntersectionObserver((seen) => {
    const now = seen.filter((x) => x.isIntersecting).map((x) => x.target);
    now.forEach((el) => eye.unobserve(el));
    if (now.length) show(now);
  }, { rootMargin: `0px 0px -${margin}% 0px` });
  items.forEach((el) => eye.observe(el));
  waiting.push(eye);
}

function riseIn(items) {
  if (!items.length) return;
  gsap.set(items, { y: 18, opacity: 0 });
  // The observer measures the moved card, so it needs no margin of its own.
  whenSeen(items, 0, (els) => gsap.to(els, { y: 0, opacity: 1, duration: 0.4, ease: EASE, stagger: 0.06, overwrite: true, clearProps: DONE }));
}

function reveals(app, screen) {
  // Never while a question is on the page: its options must all be there at once.
  if (!LONG.includes(screen) || app.querySelector('.question')) return;
  riseIn(all('.card, .group, .row, .partrow', app).filter((el) => belowFold(el) && !el.parentElement.closest('.card')));
  // Bars that show real progress fill up when they come into view
  const bars = all('.ms .bar, .meter', app).filter((bar) => belowFold(bar) && bar.querySelector('i'));
  bars.forEach((bar) => gsap.set(bar.querySelector('i'), { scaleX: 0, transformOrigin: '0 50%' }));
  if (bars.length) whenSeen(bars, 10, (els) => gsap.to(els.map((bar) => bar.querySelector('i')), { scaleX: 1, duration: 0.9, ease: EASE, stagger: 0.1, clearProps: 'transform' }));
}

// ---------- First-visit page ----------

let shownOnce = false;
function welcome(app) {
  const card = app.querySelector('.tapword-card');
  // Turn two words by itself to show that the card can be tapped, then rest.
  if (card && !shownOnce) {
    shownOnce = true;
    const show = gsap.timeline().call(() => card.click(), null, 1.4).call(() => card.click(), null, 3.6);
    card.addEventListener('pointerdown', () => show.kill(), { once: true });
  }
  const story = app.querySelector('.story');
  if (!story) return;
  const steps = [...story.children];
  if (!belowFold(steps[1])) return; // already reading it: leave it as it is

  // Starts are above the Start button, which covers the bottom quarter of the screen.
  // The line down the side is drawn by the learner's own scrolling
  watchScroll();
  story.classList.add('live');
  gsap.fromTo(app.querySelector('.s-line i'), { scaleY: 0 }, { scaleY: 1, transformOrigin: '50% 0', ease: 'none',
    scrollTrigger: { trigger: story, start: 'top 62%', end: 'clamp(bottom 66%)', scrub: 0.4 } });
  const scenes = [reviewScene, newScene, talkScene, quizScene];
  // A little depth: the word card stays behind for a moment while the page moves on
  if (card) gsap.to(card, { y: 14, ease: 'none', scrollTrigger: { trigger: card, start: 'top 12%', end: 'bottom top', scrub: true } });
  steps.forEach((li, i) => {
    ScrollTrigger.create({ trigger: li, start: 'clamp(top 62%)', onEnter: () => li.classList.add('on'), onLeaveBack: () => li.classList.remove('on') });
    const demo = li.querySelector('.demo');
    if (!belowFold(demo)) return;
    const tl = gsap.timeline({ defaults: { duration: 0.4, ease: EASE }, scrollTrigger: { trigger: li, start: 'clamp(top 62%)', once: true } });
    tl.from(demo, { y: 24, opacity: 0, clearProps: DONE });
    scenes[i](tl, (sel) => all(sel, demo));
  });
}

// Remember, check the meaning, press "good"
function reviewScene(tl, $) {
  tl.from($('.d-meaning'), { opacity: 0, y: 12 }, '+=0.5')
    .from($('.d-rates span'), { opacity: 0, y: 10, stagger: 0.06, duration: 0.3 }, '-=0.1')
    .fromTo($('.d-pick'), { scale: 1 }, { scale: 0.88, duration: 0.14, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '+=0.25');
}
// Three cards are dealt
function newScene(tl, $) {
  tl.from($('p'), { x: 50, rotation: 3, opacity: 0, stagger: 0.22, duration: 0.45 }, '-=0.2');
}
// One person speaks, the other answers
function talkScene(tl, $) {
  const [family, me] = $('p');
  tl.from(family, { scale: 0.85, opacity: 0, transformOrigin: '0 100%', ease: 'back.out(1.4)' }, '-=0.1')
    .from(me, { scale: 0.85, opacity: 0, transformOrigin: '100% 100%', ease: 'back.out(1.4)' }, '+=0.6');
}
// The options appear, then the right one is chosen
function quizScene(tl, $) {
  tl.from($('.d-opt'), { opacity: 0, y: 10, stagger: 0.1, duration: 0.3 }, '-=0.1')
    .from($('.d-check'), { scale: 0, duration: 0.45, ease: 'back.out(2.2)' }, '+=0.5')
    .fromTo($('.d-right'), { scale: 1 }, { scale: 1.03, duration: 0.15, yoyo: true, repeat: 1 }, '<');
}

// Tap card: kanji, then its reading, then the Nepali. The order a learner thinks in.
export function turnWord(card, change) {
  if (!gsap || !allowed()) { change(); return; }
  safely(() => {
    const face = card.querySelector('.tw-face');
    gsap.killTweensOf(face);
    gsap.timeline({ defaults: { ease: EASE } })
      .to(face, { opacity: 0, y: -10, duration: 0.16, ease: 'power1.in' })
      .call(() => {
        change();
        gsap.set(face, { opacity: 1, y: 0 });
        gsap.timeline({ defaults: { ease: EASE } })
          .from(card.querySelector('.tw-ja'), { y: 16, opacity: 0, duration: 0.35 })
          .from(all('rt', card), { opacity: 0, duration: 0.35, stagger: 0.12 }, '+=0.25')
          .from(card.querySelector('.tw-rule'), { scaleX: 0, duration: 0.4 }, '-=0.05')
          .from(card.querySelector('.tw-ne'), { y: 10, opacity: 0, duration: 0.35 }, '-=0.15');
      });
  });
}
