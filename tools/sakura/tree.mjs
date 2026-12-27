// Paints img/sakura.webp (day) and img/sakura-night.webp (dark theme): node tools/sakura/tree.mjs
// Every branch, petal and leaf is drawn on an empty, see-through canvas, so there is no old background
// around the tree. Shadows only fall on the tree itself (source-atop), never on the page.
// Afterwards copy the printed OUTLINE into js/sakura.js. The same seed always gives the same tree.
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';

const DAY = {
  // Petals from the heart to the rim, for flowers in the shade, in between, and in the light
  petals: [['#b0446e', '#d97c9d', '#e697b2'], ['#c4527c', '#ee9ab5', '#f6b7ca'], ['#cc5c85', '#f6b3c7', '#fcd3de']],
  edge: 'rgba(158,58,98,.5)', vein: 'rgba(190,80,120,.3)', heart: '#8f2c50', stamen: '#fbe3c4', pollen: '#d9962f',
  bark: ['#33211f', '#54382f', '#80594a'], bud: ['#a8375f', '#dc6a90'], stem: '#7c5a3c', leaf: ['#7d8f3c', '#a9793f'], shadow: 'rgba(110,30,64,.42)',
};
const NIGHT = {
  petals: [['#6f2745', '#944865', '#a75b77'], ['#87345a', '#b9617f', '#c97892'], ['#9c426a', '#d07e99', '#e097ae']],
  edge: 'rgba(84,24,50,.6)', vein: 'rgba(120,40,74,.35)', heart: '#5f1c39', stamen: '#e3b894', pollen: '#c4822f',
  bark: ['#3b2726', '#62443b', '#8d6654'], bud: ['#852c4e', '#b8557a'], stem: '#86654a', leaf: ['#6d7a3a', '#8f683c'], shadow: 'rgba(40,8,24,.5)',
};

function paint(C, W, H, S) {
  let seed = 20270131;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = (lo, hi) => lo + rnd() * (hi - lo);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

  // ---------- One flower: five petals with a notch, veins and stamens ----------
  const BOX = 64;
  function flower(tone, tilt) {
    const c = canvas(BOX * S, BOX * S), g = c.getContext('2d'), R = 25;
    g.scale(S, S); g.translate(BOX / 2, BOX / 2); g.rotate(r(0, 6.3)); g.scale(1, tilt);
    const colours = C.petals[tone], first = Math.floor(r(0, 5));
    for (let k = 0; k < 5; k++) {
      g.save(); g.rotate(((k * 2 + first) * Math.PI * 2) / 5 + r(-0.09, 0.09)); g.scale(r(0.94, 1.06), r(0.92, 1.04));
      const petal = new Path2D(`M0 0C${-R * 0.3} ${-R * 0.14} ${-R * 0.64} ${-R * 0.5} ${-R * 0.46} ${-R * 0.84}C${-R * 0.38} ${-R} ${-R * 0.2} ${-R * 1.04} ${-R * 0.1} ${-R * 1.02}L0 ${-R * 0.88}L${R * 0.1} ${-R * 1.02}C${R * 0.2} ${-R * 1.04} ${R * 0.38} ${-R} ${R * 0.46} ${-R * 0.84}C${R * 0.64} ${-R * 0.5} ${R * 0.3} ${-R * 0.14} 0 0Z`);
      const f = g.createRadialGradient(0, 0, 1, 0, 0, R);
      f.addColorStop(0, colours[0]); f.addColorStop(0.42, colours[1]); f.addColorStop(1, colours[2]);
      g.fillStyle = f; g.fill(petal); g.clip(petal);
      // One half of each petal lies a little lower
      g.fillStyle = C.edge; g.globalAlpha = 0.16; g.fillRect(0, -R * 1.1, R, R * 1.1); g.globalAlpha = 1;
      g.strokeStyle = C.vein; g.lineWidth = 0.6;
      for (const v of [-0.3, -0.12, 0.12, 0.3]) { g.beginPath(); g.moveTo(0, -R * 0.1); g.quadraticCurveTo(v * R * 0.9, -R * 0.5, v * R, -R * 0.84); g.stroke(); }
      g.strokeStyle = C.edge; g.lineWidth = 1.1; g.stroke(petal); g.restore();
    }
    g.fillStyle = C.heart; g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fill();
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * 6.283 + r(-0.15, 0.15), l = r(5.5, 10.5), x = Math.cos(a) * l, y = Math.sin(a) * l;
      g.strokeStyle = C.stamen; g.lineWidth = 0.65; g.beginPath(); g.moveTo(0, 0); g.lineTo(x, y); g.stroke();
      g.fillStyle = C.pollen; g.beginPath(); g.arc(x, y, 1.1, 0, 7); g.fill();
    }
    return c;
  }
  const flowers = [0, 1, 2].map((tone) => Array.from({ length: 14 }, (_, i) => flower(tone, [1, 0.94, 0.82, 0.68, 0.9, 0.58, 0.98][i % 7])));
  const shade = canvas(BOX, BOX); // soft shadow under a flower
  { const g = shade.getContext('2d'), f = g.createRadialGradient(32, 32, 4, 32, 32, 31); f.addColorStop(0, C.shadow); f.addColorStop(0.55, C.shadow); f.addColorStop(1, 'transparent'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }

  // ---------- The branches ----------
  const limbs = [], tips = [], singles = []; // tips carry a bunch of flowers, singles one flower
  const curve = (pts, w0, w1) => { // a smooth line through the points, thinner towards the end
    const out = [], at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))], N = 22;
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < N; k++) {
      const t = k / N, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      out.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t)));
    }
    out.push(pts.at(-1));
    out.forEach((q, i) => { q[2] = w1 + (w0 - w1) * (1 - i / (out.length - 1)) ** 0.85; });
    limbs.push(out); return out;
  };
  const twig = (x, y, a, len, w, depth) => {
    const pts = [[x, y]]; let b = a;
    for (let k = 0; k < 4; k++) { b += r(-0.2, 0.2) + (Math.sin(b) < 0 ? 0 : -0.04); x += (Math.cos(b) * len) / 4; y += (Math.sin(b) * len) / 4; pts.push([x, y]); }
    const line = curve(pts, w, 1.3);
    if (depth) for (const f of [0.35, 0.62]) { const q = line[Math.floor(line.length * f)]; twig(q[0], q[1], a + (rnd() < 0.5 ? -1 : 1) * r(0.5, 0.95), len * r(0.42, 0.62), w * 0.55, depth - 1); }
    for (const f of depth ? [0.5, 0.78, 1] : [0.55, 1]) { const q = line[Math.floor((line.length - 1) * f)]; tips.push([q[0], q[1], f === 1 ? 1 : 0.8]); }
    for (let f = 0.25; f < 1; f += 15 / len) { const q = line[Math.floor((line.length - 1) * f)]; singles.push([q[0] + r(-17, 17), q[1] + r(-15, 17)]); }
  };
  const limb = (pts, w0, w1, from, gap, len) => {
    const line = curve(pts, w0, w1); let side = 1, next = from, run = 0;
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]]; run += Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (run < next) continue;
      next = run + r(gap * 0.75, gap * 1.25); side = -side;
      const left = 1 - i / line.length;
      twig(q[0], q[1], Math.atan2(q[1] - p[1], q[0] - p[0]) + side * r(0.45, 0.95), len * (0.5 + 0.6 * left) * r(0.8, 1.15), Math.min(q[2] * 0.55, 6), left > 0.25 ? 1 : 0);
    }
    const e = line.at(-1); tips.push([e[0], e[1], 1]);
  };
  limb([[1240, 560], [1120, 408], [985, 306], [800, 246], [590, 226], [370, 168], [130, 118]], 50, 3, 330, 50, 132);
  limb([[1010, 322], [950, 190], [820, 96], [650, 34], [480, 26]], 20, 3, 110, 52, 110);
  limb([[1100, 392], [1122, 250], [1080, 120], [1106, -30]], 19, 7, 70, 56, 120);
  limb([[905, 278], [760, 330], [600, 386], [430, 404], [240, 452]], 18, 2.5, 110, 50, 118);
  limb([[1200, 508], [1080, 570], [930, 618], [770, 690], [610, 732], [440, 786]], 24, 2.5, 90, 48, 105);
  limb([[720, 346], [650, 450], [560, 530], [470, 610]], 9, 2, 50, 46, 84);

  const main = canvas(W * S, H * S), g = main.getContext('2d'); g.scale(S, S); g.lineCap = g.lineJoin = 'round';
  const wood = () => {
    const pass = (colour, wide, lift, least) => limbs.slice().sort((a, b) => a[0][2] - b[0][2]).forEach((line) => {
      g.strokeStyle = colour;
      for (let i = 1; i < line.length; i++) { const [p, q] = [line[i - 1], line[i]]; if (q[2] < least) break; g.lineWidth = Math.max(0.5, q[2] * wide); g.beginPath(); g.moveTo(p[0] - p[2] * lift * 0.4, p[1] - p[2] * lift); g.lineTo(q[0] - q[2] * lift * 0.4, q[1] - q[2] * lift); g.stroke(); }
    });
    const mix = (a, b, t) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t))})`;
    for (let k = 0; k < 8; k++) pass(k < 4 ? mix(C.bark[0], C.bark[1], k / 4) : mix(C.bark[1], C.bark[2], (k - 4) / 3), 1 - k * 0.12, k * 0.04, k ? 1 + k * 0.4 : 0);
    // The short cross marks of cherry bark
    limbs.filter((l) => l[0][2] > 15).forEach((line) => { for (let i = 2; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]]; if (q[2] < 7) break;
      const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + r(-0.15, 0.15), o = r(-0.34, 0.34) * q[2], l = q[2] * r(0.04, 0.12), x = q[0] + Math.cos(a) * o, y = q[1] + Math.sin(a) * o;
      g.strokeStyle = C.bark[0]; g.globalAlpha = r(0.25, 0.6); g.lineWidth = r(0.8, 1.6); g.beginPath(); g.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.globalAlpha = 1;
    } });
  };

  // ---------- Blossom ----------
  const bloom = (x, y, size, tone) => {
    g.globalCompositeOperation = 'source-atop'; g.drawImage(shade, x - size * 0.62 + 1.5, y - size * 0.62 + 4, size * 1.24, size * 1.24);
    g.globalCompositeOperation = 'source-over';
    const s = (size * BOX) / 50; g.save(); g.translate(x, y); g.rotate(r(0, 6.3)); g.drawImage(flowers[tone][Math.floor(r(0, 14))], -s / 2, -s / 2, s, s); g.restore();
  };
  const cluster = (x, y, k, many, tones) => { // a ball of flowers, lit from the upper left
    const R = 25 * k, all = [];
    for (let i = 0; i < many; i++) { const a = i * 2.4 + r(-0.4, 0.4), d = R * Math.sqrt((i + 0.4) / many); all.push([x + Math.cos(a) * d * 1.12, y + Math.sin(a) * d * 0.88, d / R]); }
    all.sort((a, b) => b[2] - a[2]).forEach(([u, v, out]) => { const light = (x - u + (y - v) * 1.6) / R + (1 - out) * 0.7 + r(-0.35, 0.35); bloom(u, v, r(25, 37) * (0.8 + 0.2 * k), tones[light > 0.3 ? 2 : light > -0.7 ? 1 : 0]); });
  };
  const hanging = (x, y) => { // buds on thin stems
    for (let i = 0; i < 2 + rnd() * 2; i++) {
      const a = Math.PI / 2 + r(-0.7, 0.7), l = r(30, 44), u = x + Math.cos(a) * l, v = y + Math.sin(a) * l;
      g.strokeStyle = C.stem; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (u - x) * 0.2, y + (v - y) * 0.6, u, v); g.stroke();
      const f = g.createLinearGradient(u - 4, v, u + 4, v + 8); f.addColorStop(0, C.bud[1]); f.addColorStop(1, C.bud[0]);
      g.fillStyle = f; g.beginPath(); g.ellipse(u, v + 4, 4.2, 6.4, a - Math.PI / 2, 0, 7); g.fill();
    }
  };
  const leaf = (x, y, a) => {
    const L = r(20, 30), f = g.createLinearGradient(0, 0, L, 0); f.addColorStop(0, C.leaf[1]); f.addColorStop(1, C.leaf[0]);
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.3, -L * 0.3, L * 0.7, -L * 0.24, L, 0); g.bezierCurveTo(L * 0.7, L * 0.2, L * 0.3, L * 0.26, 0, 0); g.fill();
    g.strokeStyle = C.stem; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.92, 0); g.stroke(); g.restore();
  };
  // Behind the wood: flowers in the shade. Then the wood, then the flowers in front.
  tips.forEach(([x, y, k]) => { if (rnd() < 0.6) cluster(x + r(-20, 20), y + r(-10, 20), k, 4, [0, 0, 1]); });
  singles.forEach(([x, y], i) => { if (i % 3 === 0) bloom(x, y, r(22, 30), rnd() < 0.7 ? 0 : 1); });
  wood();
  const front = [...tips, ...singles.filter((_, i) => i % 3)].map((q) => [q, q[1] + r(-40, 40)]).sort((a, b) => a[1] - b[1]);
  front.forEach(([[x, y, k]]) => {
    if (!k) { bloom(x, y, r(23, 35), rnd() < 0.45 ? 2 : 1); return; }
    if (rnd() < 0.28) hanging(x, y);
    if (rnd() < 0.24) { const a = r(0, 6.3); leaf(x + Math.cos(a) * 12, y + Math.sin(a) * 9, a); leaf(x + Math.cos(a) * 10, y + Math.sin(a) * 8, a + 0.75); }
    cluster(x, y, k * r(0.75, 1.1), Math.round(r(4, 7)), [0, 1, 2]);
  });

  // ---------- Finished size, and where the blossom begins on each of 40 lines ----------
  const end = canvas(W, H), e = end.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(main, 0, 0, W, H);
  const d = e.getImageData(0, 0, W, H).data, lines = Array(40).fill(1000);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 60) { const i = Math.floor((y * 40) / H); lines[i] = Math.min(lines[i], Math.floor((x * 1000) / W)); break; }
  return { url: end.toDataURL('image/webp', 0.8), lines };
}

const b = await chromium.launch();
const results = await Promise.all([['sakura', DAY], ['sakura-night', NIGHT]].map(async ([name, colours]) => {
  const p = await b.newPage();
  const { url, lines } = await p.evaluate(`(${paint})(${JSON.stringify(colours)}, 1184, 880, 2)`);
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`img/${name}.webp`, bytes); console.log(name, Math.round(bytes.length / 1024) + ' KB');
  return lines;
}));
console.log('OUTLINE', JSON.stringify(results[0]).replaceAll(',', ', '));
await b.close();
