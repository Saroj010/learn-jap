// Paints img/petals.webp, the falling petals and leaves: node tools/sakura/make.mjs
// The blossom branches come from a video still instead: see cut.py.
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';
// Eight squares of S px: six petals, then a green and a brown leaf
function paintPetals(S) {
  const c = document.createElement('canvas'); c.width = S * 8; c.height = S; const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.save(); g.translate(S * (i + 0.5), S / 2);
    if (i < 6) {
      g.rotate(i * 1.1); g.scale(1, [1, 0.8, 0.62, 0.95, 0.5, 0.72][i]); const R = S * 0.8; g.translate(0, R * 0.52);
      const f = g.createLinearGradient(-R * 0.2, 0, R * 0.2, -R); (i % 2 ? ['#cf5a83', '#e88aa8', '#f7bccd', '#ee9bb5'] : ['#dd7596', '#f0a5bb', '#fcdce5', '#f3b3c6']).forEach((q, k) => f.addColorStop([0, 0.3, 0.75, 1][k], q));
      g.shadowColor = 'rgba(150,70,100,.4)'; g.shadowBlur = S * 0.05; g.shadowOffsetY = S * 0.02; g.fillStyle = f;
      g.fill(new Path2D(`M0 0C${-R * 0.5} ${-R * 0.2} ${-R * 0.5} ${-R * 0.82} ${-R * 0.13} ${-R}L0 ${-R * 0.87}L${R * 0.13} ${-R}C${R * 0.44} ${-R * 0.8} ${R * 0.42} ${-R * 0.2} 0 0Z`)); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(214,120,150,.28)'; g.lineWidth = S * 0.014; for (const v of [-0.17, 0, 0.17]) { g.beginPath(); g.moveTo(0, -R * 0.08); g.quadraticCurveTo(v * R * 1.3, -R * 0.5, v * R * 1.3, -R * 0.8); g.stroke(); }
    } else {
      const L = S * 0.92; g.rotate(-0.6); g.translate(-L / 2, 0); if (i === 7) g.scale(1, 0.62);
      const f = g.createLinearGradient(0, -L * 0.25, 0, L * 0.25); (i === 6 ? ['#b9cc7c', '#93ab5c', '#6f8a48'] : ['#d3a878', '#b98a5c', '#8f6a48']).forEach((q, k) => f.addColorStop(k / 2, q));
      g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, -L * 0.32, L * 0.7, -L * 0.26, L, 0); g.bezierCurveTo(L * 0.7, L * 0.24, L * 0.25, L * 0.3, 0, 0); g.fill();
      g.strokeStyle = 'rgba(70,64,34,.55)'; g.lineWidth = S * 0.022; g.beginPath(); g.moveTo(-S * 0.03, 0); g.lineTo(L * 0.95, 0); g.stroke();
      g.lineWidth = S * 0.012; for (let k = 1; k < 6; k++) for (const v of [-1, 1]) { g.beginPath(); g.moveTo(L * k * 0.145, 0); g.quadraticCurveTo(L * (k * 0.145 + 0.08), v * L * 0.06, L * (k * 0.145 + 0.12), v * L * 0.14 * Math.sin((k / 6) * 3)); g.stroke(); }
    }
    g.restore();
  }
  return c;
}
const b = await chromium.launch(); const p = await b.newPage();
const url = await p.evaluate(`(${paintPetals})(56).toDataURL('image/webp', 0.85)`);
const bytes = Buffer.from(url.split(',')[1], 'base64');
writeFileSync('img/petals.webp', bytes); console.log(Math.round(bytes.length / 1024) + ' KB');
await b.close();
