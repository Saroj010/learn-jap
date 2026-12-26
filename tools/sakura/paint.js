// Paints the sakura tree of the home screen. Run by tools/sakura/make.mjs, not part of the website.
// The tree grows from a seed: a trunk that splits again and again, balls of blossom along the thin
// branches, young leaves between them. Light comes from the upper left, as in the landscape.
export function paint({ width: W, height: H, seed, root, heading = -Math.PI / 2, stem, thick, clouds, blossoms, size, tree = true }) {
  let a = seed | 0;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const r = (lo, hi) => lo + rnd() * (hi - lo);
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const [out, front] = make(W, H); const [back, behind] = make(W, H);
  let g = front;

  // ---------- One flower, seen from many sides ----------
  // tone: 0 = in the shade, 1 = in full light
  function flower(tone, tilt, S = 96) {
    const [c, x] = make(S, S); x.translate(S / 2, S / 2); x.rotate(r(0, 6.28)); x.scale(1, tilt);
    const mix = (d, l) => d.map((v, i) => Math.round(v + (l[i] - v) * tone));
    const edge = mix([205, 142, 164], [255, 240, 244]), mid = mix([188, 116, 144], [252, 214, 225]), deep = mix([150, 66, 100], [226, 122, 154]);
    const css = (q, o = 1) => `rgba(${q.join()},${o})`;
    const R = S * 0.46;
    for (let i = 0; i < 5; i++) {
      x.save(); x.rotate((i * Math.PI * 2) / 5 + r(-0.07, 0.07)); const k = r(0.92, 1.04); x.scale(k, k);
      const p = new Path2D(`M0 0C${-R * 0.5} ${-R * 0.2} ${-R * 0.52} ${-R * 0.82} ${-R * 0.13} ${-R}L0 ${-R * 0.87}L${R * 0.13} ${-R}C${R * 0.52} ${-R * 0.82} ${R * 0.5} ${-R * 0.2} 0 0Z`);
      const f = x.createRadialGradient(0, 0, R * 0.05, 0, 0, R); f.addColorStop(0, css(deep)); f.addColorStop(0.28, css(mid)); f.addColorStop(0.75, css(edge)); f.addColorStop(1, css(mid));
      x.shadowColor = css(mix([90, 30, 60], [170, 90, 120]), 0.45); x.shadowBlur = S * 0.05; x.fillStyle = f; x.fill(p); x.shadowBlur = 0;
      x.strokeStyle = css(deep, 0.16); x.lineWidth = S * 0.008; // veins
      for (const v of [-0.16, 0, 0.16]) { x.beginPath(); x.moveTo(0, -R * 0.1); x.quadraticCurveTo(v * R * 1.4, -R * 0.5, v * R * 1.5, -R * 0.82); x.stroke(); }
      x.restore();
    }
    x.fillStyle = css(mix([110, 40, 70], [190, 72, 108])); x.beginPath(); x.arc(0, 0, R * 0.1, 0, 7); x.fill();
    for (let i = 0; i < 17; i++) { // stamens
      const t = r(0, 6.28), l = r(0.22, 0.46) * R; x.strokeStyle = css(mix([150, 80, 105], [240, 170, 190]), 0.9); x.lineWidth = S * 0.011;
      x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(t) * l, Math.sin(t) * l); x.stroke();
      x.fillStyle = css(mix([150, 100, 40], [238, 190, 96])); x.beginPath(); x.arc(Math.cos(t) * l, Math.sin(t) * l, S * 0.017, 0, 7); x.fill();
    }
    return c;
  }
  const sheets = [0.12, 0.32, 0.52, 0.72, 0.88, 1].map((tone) => Array.from({ length: 14 }, (_, i) => flower(tone, [1, 0.9, 0.75, 0.55, 0.95, 0.66, 0.42][i % 7])));

  function leaf(x, y, len, turn, tone) {
    g.save(); g.translate(x, y); g.rotate(turn);
    const f = g.createLinearGradient(0, -len * 0.2, 0, len * 0.2); // young sakura leaves are green with a bronze side
    f.addColorStop(0, `rgb(${150 + 50 * tone},${165 + 45 * tone},${88 + 40 * tone})`); f.addColorStop(1, `rgb(${128 + 40 * tone},${104 + 40 * tone},${66 + 30 * tone})`);
    g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.3, -len * 0.3, len * 0.72, -len * 0.22, len, 0); g.bezierCurveTo(len * 0.7, len * 0.2, len * 0.3, len * 0.26, 0, 0); g.fill();
    g.strokeStyle = 'rgba(90,80,45,.5)'; g.lineWidth = len * 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.92, 0); g.stroke(); g.restore();
  }

  // ---------- The tree ----------
  // "Space colonization": the crown is a set of clouds full of points that want light. In every round the
  // wood grows one step towards the points nearest to it, and a point that is reached is gone.
  const inCloud = ([cx, cy, rx, ry]) => { const t = r(0, 6.28), d = Math.sqrt(rnd()); return [cx + Math.cos(t) * d * rx, cy + Math.sin(t) * d * ry]; };
  const area = clouds.reduce((sum, c) => sum + c[2] * c[3], 0);
  const pick = () => { let q = rnd() * area; for (const c of clouds) { q -= c[2] * c[3]; if (q <= 0) return c; } return clouds.at(-1); };
  const STEP = 9;
  let wants = Array.from({ length: Math.round(area / 95) }, () => inCloud(pick()));
  const nodes = [{ x: root[0], y: root[1], up: null, ang: heading, kids: 0 }];
  const add = (from, ang) => { const n = { x: from.x + Math.cos(ang) * STEP, y: from.y + Math.sin(ang) * STEP, up: from, ang, kids: 0 }; from.kids++; nodes.push(n); return n; };
  let tip = nodes[0], bend = 0;
  for (let gone = 0; gone < stem; gone += STEP) { bend += r(-0.05, 0.05) - bend * 0.12; tip = add(tip, heading + bend + Math.sin(gone / 95) * (tree ? 0.17 : 0.1)); }
  const trunk = nodes.length;
  for (let round = 0; round < 260 && wants.length; round++) {
    const pull = new Map(), first = Math.max(0, trunk - 6);
    wants = wants.filter(([x, y]) => {
      let best = null, d = 1e9;
      for (let i = first; i < nodes.length; i++) { const n = nodes[i]; if (n.kids > 2) continue; const q = (n.x - x) ** 2 + (n.y - y) ** 2; if (q < d) { d = q; best = n; } }
      if (d < 20 * 20) return false;
      const v = pull.get(best) || [0, 0], l = Math.sqrt(d); v[0] += (x - best.x) / l; v[1] += (y - best.y) / l; pull.set(best, v); return true;
    });
    pull.forEach((v, n) => {
      if (n.kids > 2) return;
      let turn = Math.atan2(v[1], v[0]) - n.ang; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      add(n, n.ang + Math.max(-0.42, Math.min(0.42, turn)) + r(-0.13, 0.13)); // wood never turns sharply
    });
  }
  // Thickness: a branch is as thick as all the branches it carries together
  nodes.forEach((n) => { n.sum = 0; });
  for (let i = nodes.length - 1; i > 0; i--) { const n = nodes[i]; if (!n.sum) n.sum = 1; nodes[i].up.sum += n.sum; }
  const thin = size * 0.16, power = Math.log(thick / thin) / Math.log(nodes[0].sum);
  nodes.forEach((n, i) => { n.w = thin * Math.pow(n.sum, power); if (tree && i < trunk) n.w *= 1.22 - 0.22 * (i / trunk) + 0.75 * Math.exp(-i * 0.2); });

  const LIGHT = [-0.62, -0.78], shade = (v) => { const q = Math.max(0, Math.min(1, v)); return `rgb(${[[44, 32, 33], [172, 150, 140]].reduce((d, l) => d.map((e, i) => Math.round(e + (l[i] - e) * q))).join()})`; };
  function wood(n) {
    const { x: x0, y: y0, w: w0 } = n.up, { x: x1, y: y1, w: w1 } = n, t = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(t), ny = Math.cos(t);
    const A = w0 / 2, B = w1 / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, k = nx * LIGHT[0] + ny * LIGHT[1];
    const f = g.createLinearGradient(mx - nx * A, my - ny * A, mx + nx * A, my + ny * A);
    f.addColorStop(0, shade(0.26 - k * 0.42)); f.addColorStop(0.5 + k * 0.2, shade(0.46)); f.addColorStop(1, shade(0.26 + k * 0.42));
    g.fillStyle = f; g.beginPath(); const ox = Math.cos(t) * 3, oy = Math.sin(t) * 3; // a little overlap, so no line shows between two pieces
    g.moveTo(x0 - nx * A - ox, y0 - ny * A - oy); g.lineTo(x1 - nx * B + ox, y1 - ny * B + oy); g.lineTo(x1 + nx * B + ox, y1 + ny * B + oy); g.lineTo(x0 + nx * A - ox, y0 + ny * A - oy); g.fill();
    if (!tree || y1 < root[1] - 90) { g.beginPath(); g.arc(x1, y1, B * 0.985, 0, 7); g.fill(); } // hides the joints
  }
  // Bark: short lines around the trunk and long cracks along it, as old cherry trees have
  function bark(n) {
    if (n.w < size * 0.75) return;
    const nx = -Math.sin(n.ang), ny = Math.cos(n.ang), cx = Math.cos(n.ang), cy = Math.sin(n.ang), A = n.w / 2;
    for (let i = 0; i < n.w * 0.2; i++) {
      const u = r(-0.9, 0.9), l = Math.min(r(0.08, 0.5), 0.97 - Math.abs(u)) * A, v = r(-0.5, 0.5) * STEP, px = n.x + nx * u * A + cx * v, py = n.y + ny * u * A + cy * v, sag = r(1, 3);
      g.strokeStyle = rnd() < 0.6 ? `rgba(30,20,21,${r(0.1, 0.42)})` : `rgba(214,194,182,${r(0.08, 0.32)})`; g.lineWidth = r(0.6, 2);
      g.beginPath(); g.moveTo(px - nx * l, py - ny * l); g.quadraticCurveTo(px - cx * sag, py - cy * sag, px + nx * l, py + ny * l); g.stroke();
    }
    for (let i = 0; i < n.w * 0.2; i++) {
      const u = r(-0.85, 0.85), l = r(8, 46), px = n.x + nx * u * A, py = n.y + ny * u * A, j = r(-3, 3);
      g.strokeStyle = `rgba(26,17,19,${r(0.15, 0.5)})`; g.lineWidth = r(0.8, 2.4); g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + cx * l * 0.5 + nx * j, py + cy * l * 0.5 + ny * j, px + cx * l, py + cy * l); g.stroke();
    }
  }

  // Balls of blossom on the thin wood. The far ones are drawn first, in the shade.
  const twigs = nodes.filter((n, i) => i > trunk && n.w < size * 0.62);
  const top = Math.min(...twigs.map((n) => n.y)), low = Math.max(...twigs.map((n) => n.y));
  const balls = Array.from({ length: blossoms }, () => { const n = twigs[Math.floor(rnd() * twigs.length)]; return { x: n.x + r(-1, 1) * size * 0.8, y: n.y + r(-1, 1) * size * 0.8, z: rnd(), R: size * r(0.7, 1.7) }; }).sort((p, q) => p.z - q.z);
  function ball(b) {
    const cloud = clouds.reduce((m, c) => { const d = ((b.x - c[0]) / c[2]) ** 2 + ((b.y - c[1]) / c[3]) ** 2; return d < m[0] ? [d, c] : m; }, [1e9, null])[1];
    const side = Math.max(-1, Math.min(1, -((b.x - cloud[0]) / cloud[2]) * 0.45 - ((b.y - cloud[1]) / cloud[3]) * 0.85)); // which side of its cloud
    const n = Math.round(5 + (b.R / size) * 6);
    const petals = Array.from({ length: n }, () => { const t = r(0, 6.28), d = Math.sqrt(rnd()) * b.R; return [Math.cos(t) * d, Math.sin(t) * d * 0.9]; }).sort((p, q) => q[1] - p[1]);
    if (rnd() < 0.3) for (let i = 0; i < 2; i++) leaf(b.x + r(-1, 1) * b.R, b.y + r(-1, 1) * b.R, size * r(0.9, 1.5), r(0, 6.28), b.z);
    for (const [dx, dy] of petals) {
      const lit = ((-dx * 0.55 - dy * 0.85) / b.R) * 0.2; // round: bright towards the light
      const tone = Math.max(0, Math.min(0.999, 0.4 + lit + side * 0.27 + b.z * 0.3 + r(-0.1, 0.1)));
      const set = sheets[Math.floor(tone * sheets.length)], im = set[Math.floor(rnd() * set.length)], s = size * r(0.85, 1.3) * (0.72 + b.z * 0.4);
      g.drawImage(im, b.x + dx - s / 2, b.y + dy - s / 2, s, s);
    }
  }
  const far = balls.filter((b) => b.z < 0.4), near = balls.filter((b) => b.z >= 0.4);
  g = behind; far.forEach(ball); g = front; // the far blossoms are blurred once, all together
  g.filter = `blur(${size * 0.05}px)`; g.drawImage(back, 0, 0); g.filter = 'none';
  const order = nodes.slice(1).sort((p, q) => p.w - q.w); order.forEach(wood); order.forEach(bark);
  near.forEach(ball);

  // Petals on the ground around the foot of the trunk
  if (tree) for (let i = 0; i < 150; i++) {
    const d = (rnd() + rnd() + rnd() - 1.5) * W * 0.5, y = root[1] + r(-0.4, 1) * H * 0.012, tone = r(0.4, 1);
    g.fillStyle = `rgba(${215 + 38 * tone},${150 + 66 * tone},${172 + 52 * tone},.95)`; g.beginPath(); g.ellipse(root[0] + d, y, size * r(0.16, 0.34), size * r(0.07, 0.15), r(-0.6, 0.6), 0, 7); g.fill();
  }
  return out;
}

// The falling petals and leaves: one strip of eight squares, six petals and two leaves
export function paintPetals(S) {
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
