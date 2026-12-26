// Makes the pictures in img/ (sakura trees, a branch, and the falling petals and leaves): node tools/sakura/make.mjs
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
// root: where the wood starts. stem: how far it grows before it splits.
// clouds: the parts of the crown, each [middle x, middle y, half width, half height].
// shrink: painted large, saved small, for the trees in the distance.
const TREES = {
  'sakura-phone': { width: 600, height: 1180, seed: 21, root: [470, 1162], heading: -1.6, stem: 520, thick: 56, blossoms: 1500, size: 16, quality: 0.66,
    clouds: [[230, 200, 140, 85], [390, 110, 150, 85], [530, 210, 110, 110], [340, 300, 130, 75], [170, 340, 110, 65], [500, 390, 110, 80], [270, 450, 130, 60]] },
  'sakura-wide': { width: 1060, height: 1340, seed: 33, root: [560, 1320], heading: -1.54, stem: 490, thick: 78, blossoms: 3000, size: 18, quality: 0.66,
    clouds: [[300, 330, 190, 120], [540, 190, 220, 130], [800, 310, 190, 125], [560, 420, 200, 100], [190, 540, 150, 80], [900, 540, 130, 85], [400, 640, 160, 70], [730, 660, 160, 75]] },
  'sakura-far': { width: 1000, height: 1000, seed: 12, root: [510, 985], heading: -1.6, stem: 300, thick: 74, blossoms: 2600, size: 20, quality: 0.7, shrink: 0.44,
    clouds: [[270, 320, 190, 120], [510, 190, 220, 130], [750, 330, 180, 125], [500, 430, 210, 100], [190, 540, 130, 80], [820, 560, 130, 80]] },
  'sakura-branch': { width: 560, height: 270, seed: 5, tree: false, root: [575, 34], heading: 3.02, stem: 150, thick: 21, blossoms: 420, size: 17, quality: 0.72,
    clouds: [[380, 70, 80, 42], [250, 62, 95, 40], [120, 70, 72, 36], [300, 128, 70, 40], [170, 120, 55, 30], [430, 135, 48, 46], [330, 190, 32, 30]] }
};
const js = readFileSync(new URL('./paint.js', import.meta.url), 'utf8').replace(/export function (\w+)/g, 'window.$1 = function');
const b = await chromium.launch(); const p = await b.newPage(); await p.addScriptTag({ content: js });
mkdirSync('img', { recursive: true });
const save = (name, url) => { const bytes = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`img/${name}.webp`, bytes); console.log(name, Math.round(bytes.length / 1024) + ' KB'); };
for (const [name, t] of Object.entries(TREES)) save(name, await p.evaluate((o) => {
  let c = window.paint(o);
  if (o.shrink) { const d = document.createElement('canvas'); d.width = c.width * o.shrink; d.height = c.height * o.shrink; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); c = d; }
  return c.toDataURL('image/webp', o.quality);
}, t));
save('petals', await p.evaluate(() => window.paintPetals(56).toDataURL('image/webp', 0.85)));
await b.close();
