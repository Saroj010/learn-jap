// Makes the pictures in img/ (two sakura trees, and the falling petals and leaves): node tools/sakura/make.mjs
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
// clouds: the parts of the crown, each [middle x, middle y, half width, half height]
const TREES = {
  phone: { width: 600, height: 1180, seed: 21, trunkX: 470, forkY: 640, lean: -0.03, thick: 56, blossoms: 1500, size: 16, quality: 0.66,
    clouds: [[230, 200, 140, 85], [390, 110, 150, 85], [530, 210, 110, 110], [340, 300, 130, 75], [170, 340, 110, 65], [500, 390, 110, 80], [270, 450, 130, 60]] },
  wide: { width: 1060, height: 1340, seed: 33, trunkX: 560, forkY: 830, lean: 0.03, thick: 78, blossoms: 3000, size: 18, quality: 0.66,
    clouds: [[300, 330, 190, 120], [540, 190, 220, 130], [800, 310, 190, 125], [560, 420, 200, 100], [190, 540, 150, 80], [900, 540, 130, 85], [400, 640, 160, 70], [730, 660, 160, 75]] }
};
const js = readFileSync(new URL('./paint.js', import.meta.url), 'utf8').replace(/export function (\w+)/g, 'window.$1 = function');
const b = await chromium.launch(); const p = await b.newPage(); await p.addScriptTag({ content: js });
mkdirSync('img', { recursive: true });
const save = (name, url) => { const bytes = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`img/${name}.webp`, bytes); console.log(name, Math.round(bytes.length / 1024) + ' KB'); };
for (const [name, t] of Object.entries(TREES)) save(`sakura-${name}`, await p.evaluate((o) => window.paint(o).toDataURL('image/webp', o.quality), t));
save('petals', await p.evaluate(() => window.paintPetals(56).toDataURL('image/webp', 0.85)));
await b.close();
