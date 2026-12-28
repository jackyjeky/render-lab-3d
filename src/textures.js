// Semua tekstur digambar di canvas. Seeded RNG supaya setiap render identik.
import * as THREE from 'three';

export function fnv1a(value) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, { srgb = true, repeat } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function speckle(g, w, h, r, n, alpha = 0.12, size = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() > 0.5 ? `rgba(255,240,220,${alpha * r()})` : `rgba(20,8,20,${alpha * 1.6 * r()})`;
    const s = 1 + r() * size;
    g.fillRect(r() * w, r() * h, s, s);
  }
}

function blotches(g, w, h, r, n, color, radius) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = radius * (0.3 + r());
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

function crack(g, r, x, y, len, width = 2) {
  g.strokeStyle = 'rgba(25,14,22,0.7)';
  g.lineWidth = width;
  g.beginPath(); g.moveTo(x, y);
  let a = r() * Math.PI * 2;
  for (let i = 0; i < 7; i++) {
    a += (r() - 0.5) * 1.4;
    x += Math.cos(a) * len / 7; y += Math.sin(a) * len / 7;
    g.lineTo(x, y);
  }
  g.stroke();
}

// Batu jalan: warna + height map (bump)
export function cobble(seed = 1, repeat = [3, 14]) {
  const r = rng(seed), S = 1024;
  const [c, g] = canvas(S), [b, h] = canvas(S);
  g.fillStyle = '#2b2026'; g.fillRect(0, 0, S, S);
  h.fillStyle = '#000'; h.fillRect(0, 0, S, S);
  const N = 7, cell = S / N;
  for (let j = 0; j < N; j++) {
    for (let i = -1; i < N; i++) {
      const ox = (j % 2) * cell * 0.5;
      const cx = i * cell + cell / 2 + ox, cy = j * cell + cell / 2;
      const pts = [];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const ex = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55);
        const ey = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.55);
        pts.push([ex * cell * (0.43 + r() * 0.05), ey * cell * (0.43 + r() * 0.05)]);
      }
      const hue = 12 + r() * 28, sat = 8 + r() * 18, lit = 30 + r() * 22;
      const seedStone = Math.floor(r() * 1e9);
      for (const wrap of [0, S]) { // tileable
        const rs = rng(seedStone);
        const path = (ctx, sc = 1) => {
          ctx.beginPath();
          pts.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](cx + wrap + p[0] * sc, cy + p[1] * sc));
          ctx.closePath();
        };
        path(g);
        g.fillStyle = hsl(hue, sat, lit); g.fill();
        g.save(); g.clip();
        blotches(g, cell, cell, rs, 0, '', 0);
        for (let k = 0; k < 90; k++) {
          g.fillStyle = hsl(hue + rs() * 20 - 10, sat, lit + rs() * 24 - 12, 0.45);
          g.fillRect(cx + wrap + (rs() - 0.5) * cell, cy + (rs() - 0.5) * cell, 3 + rs() * 10, 3 + rs() * 7);
        }
        if (rs() > 0.55) crack(g, rs, cx + wrap + (rs() - 0.5) * 60, cy + (rs() - 0.5) * 60, cell * 0.8, 3);
        g.restore();
        g.lineWidth = 5;
        path(g, 0.95); g.strokeStyle = 'rgba(255,215,180,0.16)'; g.stroke();
        for (let k = 0; k < 6; k++) {
          path(h, 1 - k * 0.07);
          const v = 80 + k * 28;
          h.fillStyle = `rgb(${v},${v},${v})`; h.fill();
        }
      }
    }
  }
  blotches(g, S, S, r, 30, 'rgba(78,96,40,0.30)', 70);
  speckle(g, S, S, r, 14000, 0.2, 3);
  speckle(h, S, S, r, 8000, 0.2, 4);
  return { map: tex(c, { repeat }), bump: tex(b, { srgb: false, repeat }) };
}

export function plaster(seed, hue = 32, sat = 45, light = 66) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = hsl(hue, sat, light); g.fillRect(0, 0, S, S);
  blotches(g, S, S, r, 70, hsl(hue - 8, sat, light - 22, 0.22), 80);
  blotches(g, S, S, r, 40, hsl(hue + 8, sat + 10, light + 14, 0.25), 60);
  speckle(g, S, S, r, 9000, 0.22, 3);
  for (let i = 0; i < 4; i++) crack(g, r, r() * S, r() * S, 110, 1.5);
  // shading pinggiran + noda air dari atas
  for (const [x0, y0, x1, y1] of [[0, 0, 70, 0], [S, 0, S - 70, 0], [0, 0, 0, 120], [0, S, 0, S - 90]]) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(60,25,30,0.45)'); gr.addColorStop(1, 'rgba(60,25,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  return tex(c);
}

export function wood(seed, hue = 22, light = 24, repeat) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = hsl(hue, 42, light); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    let x = r() * S;
    g.strokeStyle = hsl(hue + r() * 10 - 5, 35 + r() * 20, light + r() * 22 - 11, 0.55);
    g.lineWidth = 1 + r() * 5;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= S; y += 32) { x += (r() - 0.5) * 7; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const x = r() * S, y = r() * S;
    for (let k = 5; k > 0; k--) {
      g.strokeStyle = 'rgba(20,8,6,0.5)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, k * 4, k * 9, 0, 0, Math.PI * 2); g.stroke();
    }
  }
  for (let x = 0; x < S; x += 128) { g.fillStyle = 'rgba(12,5,8,0.65)'; g.fillRect(x, 0, 5, S); }
  speckle(g, S, S, r, 5000, 0.2);
  return tex(c, { repeat });
}

export function stoneBlocks(seed, repeat = [2, 1]) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = '#33252c'; g.fillRect(0, 0, S, S);
  const rows = 5, hh = S / rows;
  for (let j = 0; j < rows; j++) {
    let x = -r() * 80;
    while (x < S) {
      const w = 80 + r() * 90;
      g.fillStyle = hsl(15 + r() * 25, 10 + r() * 12, 34 + r() * 18);
      g.beginPath(); g.roundRect(x + 4, j * hh + 4, w - 8, hh - 8, 14); g.fill();
      g.fillStyle = 'rgba(255,220,190,0.18)'; g.fillRect(x + 12, j * hh + 7, w - 24, 6);
      g.fillStyle = 'rgba(20,8,20,0.3)'; g.fillRect(x + 12, j * hh + hh - 14, w - 24, 7);
      if (r() > 0.6) crack(g, r, x + w / 2, j * hh + hh / 2, 60);
      x += w;
    }
  }
  speckle(g, S, S, r, 8000, 0.25);
  return tex(c, { repeat });
}

export function roofTiles(seed, hue, repeat = [3, 2]) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = hsl(hue, 40, 14); g.fillRect(0, 0, S, S);
  const rows = 6, cols = 7, tw = S / cols, th = S / rows;
  for (let j = rows; j >= 0; j--) {
    for (let i = -1; i <= cols; i++) {
      const x = i * tw + (j % 2) * tw / 2, y = j * th - th * 0.35;
      const l = 27 + r() * 20;
      const gr = g.createLinearGradient(0, y, 0, y + th * 1.3);
      gr.addColorStop(0, hsl(hue, 45, l - 14)); gr.addColorStop(1, hsl(hue + r() * 12, 50, l + 6));
      g.fillStyle = gr;
      g.beginPath(); g.roundRect(x + 2, y, tw - 4, th * 1.3, [0, 0, tw / 2.4, tw / 2.4]); g.fill();
      g.strokeStyle = 'rgba(15,5,10,0.6)'; g.lineWidth = 3; g.stroke();
    }
  }
  speckle(g, S, S, r, 6000, 0.25);
  return tex(c, { repeat });
}

export function fabric(seed, base, opts = {}) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 4) {
    g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.06})`; g.fillRect(i, 0, 2, S);
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`; g.fillRect(0, i, S, 2);
  }
  // lipatan kain
  for (let i = 0; i < 14; i++) {
    const x = r() * S, w = 16 + r() * 40;
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    const d = r() > 0.5 ? '0,0,0' : '180,160,255';
    gr.addColorStop(0, `rgba(${d},0)`); gr.addColorStop(0.5, `rgba(${d},0.09)`); gr.addColorStop(1, `rgba(${d},0)`);
    g.fillStyle = gr; g.fillRect(x, 0, w, S);
  }
  speckle(g, S, S, r, 7000, 0.18);
  const stitch = (x0, y0, x1, y1) => {
    g.setLineDash([12, 9]); g.strokeStyle = 'rgba(240,196,110,0.75)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
  };
  const goldBar = (x, y, w, h) => {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, '#8a5a17'); gr.addColorStop(0.5, '#ffd978'); gr.addColorStop(1, '#a56b1c');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  };
  if (opts.jacket) {
    g.fillStyle = 'rgba(8,4,16,0.75)'; g.fillRect(S * 0.43, 0, S * 0.14, S);
    goldBar(S * 0.42, 0, 14, S); goldBar(S * 0.57, 0, 14, S);
    for (const y of [90, 190, 290]) {
      goldBar(S * 0.43, y, S * 0.14, 12);
      g.fillStyle = '#ffe6a0'; g.beginPath(); g.arc(S / 2, y + 6, 13, 0, 7); g.fill();
    }
    goldBar(0, S - 38, S, 16);
    stitch(60, 0, 130, S); stitch(S - 60, 0, S - 130, S);
    stitch(0, S - 58, S, S - 58);
  }
  if (opts.trim) {
    goldBar(0, S - 60, S, 26); goldBar(0, S - 20, S, 8);
    stitch(24, 0, 24, S - 70); stitch(S - 24, 0, S - 24, S - 70);
  }
  return tex(c);
}

export function leather(seed, base = '#3a2119') {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  blotches(g, S, S, r, 80, 'rgba(180,110,70,0.20)', 40);
  speckle(g, S, S, r, 14000, 0.3, 4);
  for (let i = 0; i < 40; i++) crack(g, r, r() * S, r() * S, 50, 1);
  return tex(c);
}

export function metal(seed, hue = 38, sat = 55, light = 45) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  const gr = g.createLinearGradient(0, 0, S, S);
  gr.addColorStop(0, hsl(hue, sat, light - 16)); gr.addColorStop(0.45, hsl(hue, sat, light + 18));
  gr.addColorStop(0.6, hsl(hue, sat, light - 8)); gr.addColorStop(1, hsl(hue, sat, light + 6));
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) {
    g.strokeStyle = r() > 0.5 ? 'rgba(255,245,220,0.18)' : 'rgba(30,14,8,0.22)';
    g.lineWidth = 1;
    const x = r() * S, y = r() * S, l = 10 + r() * 50;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + l * 0.2); g.stroke();
  }
  blotches(g, S, S, r, 30, 'rgba(25,30,30,0.35)', 60);
  return tex(c);
}

export function skin() {
  const r = rng(9), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = '#f2c3a3'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, r, 40, 'rgba(230,120,100,0.14)', 90);
  speckle(g, S, S, r, 2500, 0.07, 2);
  return tex(c);
}

export function hair(seed, palette = ['#2c1248', '#57288a', '#43206e', '#1d0b33']) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  const gr = g.createLinearGradient(0, 0, 0, S);
  gr.addColorStop(0, palette[0]); gr.addColorStop(0.35, palette[1]); gr.addColorStop(0.5, palette[2]); gr.addColorStop(1, palette[3]);
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 420; i++) {
    const highlight = palette[4] ?? '#BE8CFF';
    g.strokeStyle = r() > 0.55 ? `${highlight}${Math.round((0.12 + r() * 0.3) * 255).toString(16).padStart(2, '0')}` : `rgba(10,2,22,${0.2 + r() * 0.35})`;
    g.lineWidth = 1 + r() * 3;
    const x = r() * S;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (r() - 0.5) * 30, S / 2, x + (r() - 0.5) * 20, S); g.stroke();
  }
  return tex(c);
}

// Wajah anime (transparan, ditempel di depan kepala) + emissive untuk iris
export function face(expression = 'neutral', iris = ['#24063f', '#7a2bd8', '#ffb347']) {
  const S = 1024;
  const [c, g] = canvas(S), [e, eg] = canvas(S);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  const eye = (cx, m) => {
    g.save(); g.translate(cx, 540); g.scale(m, expression === 'shock' ? 1.24 : 1);
    const shape = () => {
      g.beginPath();
      g.moveTo(-140, -30);
      g.bezierCurveTo(-80, -112, 80, -118, 142, -62);
      g.bezierCurveTo(138, 30, 95, 100, 10, 105);
      g.bezierCurveTo(-80, 108, -130, 50, -140, -30);
      g.closePath();
    };
    shape(); g.fillStyle = '#FFF8F4'; g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(90,60,100,0.30)'; g.fillRect(-160, -130, 320, 75);
    if (expression !== 'closed' && expression !== 'blink') {
      const ir = g.createLinearGradient(0, -90, 0, 110);
      ir.addColorStop(0, iris[0]); ir.addColorStop(0.45, iris[1]); ir.addColorStop(1, iris[2]);
      g.fillStyle = ir; g.beginPath(); g.ellipse(0, 10, 80, 105, 0, 0, 7); g.fill();
      g.lineWidth = 10; g.strokeStyle = '#1b0430'; g.stroke();
      g.fillStyle = '#12021f'; g.beginPath(); g.ellipse(0, 6, 33, 55, 0, 0, 7); g.fill();
      for (let k = -5; k <= 5; k++) {
        g.strokeStyle = 'rgba(255,205,130,0.8)'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(k * 9, 60); g.lineTo(k * 14, 98); g.stroke();
      }
      g.fillStyle = '#fff';
      g.beginPath(); g.ellipse(-30 * m, -30, 25, 32, -0.4, 0, 7); g.fill();
      g.beginPath(); g.arc(34 * m, 52, 12, 0, 7); g.fill();
      g.beginPath(); g.arc(-76 * m, 16, 7, 0, 7); g.fill();
    }
    g.restore();
    // bulu mata
    g.fillStyle = '#1c0a22';
    g.beginPath();
    if (expression === 'closed' || expression === 'blink') {
      g.moveTo(-145, -5); g.quadraticCurveTo(0, 92, 145, -5);
      g.lineWidth = 22; g.strokeStyle = '#1c0a22'; g.stroke();
    } else {
      g.moveTo(-152, -22);
      g.bezierCurveTo(-90, -135, 90, -145, 150, -82);
      g.lineTo(188, -96); g.lineTo(150, -40);
      g.bezierCurveTo(80, -100, -70, -98, -152, -22);
      g.fill();
      g.lineWidth = 15;
      g.beginPath(); g.moveTo(-112, -78); g.quadraticCurveTo(-74, -144, -28, -136); g.stroke();
      g.beginPath(); g.moveTo(8, -136); g.quadraticCurveTo(70, -151, 118, -102); g.stroke();
      g.beginPath(); g.moveTo(112, -75); g.quadraticCurveTo(148, -104, 174, -119); g.stroke();
    }
    g.strokeStyle = '#5a2a35'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(-60, 112); g.quadraticCurveTo(20, 130, 90, 96); g.stroke();
    g.restore();

    eg.save(); eg.translate(cx, 540);
    const rg = eg.createRadialGradient(0, 45, 5, 0, 45, 70);
    rg.addColorStop(0, '#c88aff'); rg.addColorStop(1, '#000');
    eg.fillStyle = rg; eg.beginPath(); eg.ellipse(0, 40, 68, 62, 0, 0, 7); eg.fill();
    eg.restore();
  };
  eye(300, -1); eye(724, 1);
  // alis tegas
  g.fillStyle = '#2a0f3e';
  for (const [cx, m] of [[300, -1], [724, 1]]) {
    g.save(); g.translate(cx, 375); g.scale(m, 1);
    const tilt = expression === 'angry' ? -42 : expression === 'shock' ? 22 : 0;
    g.beginPath(); g.moveTo(-140, 30 + tilt); g.quadraticCurveTo(0, -30, 140, -22 - tilt); g.lineTo(138, 0); g.quadraticCurveTo(0, -4, -140, 30 + tilt); g.fill();
    g.restore();
  }
  // blush, hidung, mulut, goresan
  for (const x of [225, 800]) {
    const b = g.createRadialGradient(x, 712, 5, x, 712, 100);
    b.addColorStop(0, 'rgba(240,90,95,0.45)'); b.addColorStop(1, 'rgba(240,90,95,0)');
    g.fillStyle = b; g.fillRect(x - 100, 612, 200, 200);
  }
  g.strokeStyle = 'rgba(160,80,70,0.8)'; g.lineWidth = 10; g.lineCap = 'round';
  g.beginPath(); g.moveTo(520, 690); g.lineTo(504, 722); g.stroke();
  g.strokeStyle = '#6b2230'; g.lineWidth = 14;
  g.beginPath();
  if (expression === 'shock' || expression === 'open') {
    g.ellipse(512, 820, 42, 52, 0, 0, Math.PI * 2);
  } else if (expression === 'happy' || expression === 'smile') {
    g.moveTo(438, 806); g.quadraticCurveTo(512, 880, 588, 806);
  } else if (expression === 'flat' || expression === 'angry') {
    g.moveTo(438, 820); g.lineTo(588, 820);
  } else {
    g.moveTo(438, 820); g.quadraticCurveTo(512, 838, 588, 806);
  }
  g.stroke();
  g.strokeStyle = 'rgba(170,45,60,0.85)'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(735, 690); g.lineTo(830, 745); g.stroke();
  return { map: tex(c), emissive: tex(e) };
}

export function mask() {
  const r = rng(33), S = 1024;
  const [c, g] = canvas(S);
  g.fillStyle = '#5a453f'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 420; i++) {
    let x = r() * S;
    g.strokeStyle = r() > 0.5 ? 'rgba(170,120,90,0.35)' : 'rgba(18,8,10,0.55)';
    g.lineWidth = 2 + r() * 9;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= S; y += 64) { x += (r() - 0.5) * 18; g.lineTo(x, y); }
    g.stroke();
  }
  // pelat logam dengan paku
  const plate = (x, y, w, h) => {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, '#3b3440'); gr.addColorStop(0.5, '#9a8a86'); gr.addColorStop(1, '#2d2630');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = '#140c12'; g.lineWidth = 8; g.strokeRect(x, y, w, h);
    for (let k = 0; k < Math.max(w, h); k += 90) {
      const px = w > h ? x + 40 + k : x + w / 2, py = w > h ? y + h / 2 : y + 40 + k;
      if (px > x + w - 20 || py > y + h - 20) continue;
      g.fillStyle = '#d9b27a'; g.beginPath(); g.arc(px, py, 17, 0, 7); g.fill();
      g.fillStyle = '#4a2f22'; g.beginPath(); g.arc(px + 4, py + 4, 8, 0, 7); g.fill();
    }
  };
  plate(0, 250, S, 110); plate(455, 0, 114, S); plate(0, 790, S, 80);
  for (let i = 0; i < 25; i++) crack(g, r, r() * S, r() * S, 130, 4);
  blotches(g, S, S, r, 50, 'rgba(10,0,5,0.5)', 110);
  speckle(g, S, S, r, 16000, 0.3, 4);
  return tex(c);
}

export function windowPane(seed, lit) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  const gr = g.createLinearGradient(0, 0, S, S);
  if (lit) { gr.addColorStop(0, '#ffdf8a'); gr.addColorStop(1, '#e8721f'); }
  else { gr.addColorStop(0, '#f2a27a'); gr.addColorStop(0.45, '#6a4b86'); gr.addColorStop(1, '#1d1838'); }
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  if (lit) blotches(g, S, S, r, 14, 'rgba(120,35,10,0.55)', 120);
  else for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,220,200,0.16)'; g.fillRect(i * 150, 0, 40, S); }
  speckle(g, S, S, r, 3000, 0.2);
  g.strokeStyle = '#2a1512'; g.lineWidth = 26;
  g.strokeRect(0, 0, S, S);
  g.lineWidth = 14;
  g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.moveTo(0, S / 3); g.lineTo(S, S / 3); g.moveTo(0, S * 2 / 3); g.lineTo(S, S * 2 / 3); g.stroke();
  return tex(c);
}

export function clockFace() {
  const S = 1024;
  const [c, g] = canvas(S);
  const gr = g.createRadialGradient(512, 512, 40, 512, 512, 500);
  gr.addColorStop(0, '#fff0c0'); gr.addColorStop(1, '#e79a45');
  g.fillStyle = gr; g.beginPath(); g.arc(512, 512, 505, 0, 7); g.fill();
  g.strokeStyle = '#3b1d18'; g.lineWidth = 36; g.stroke();
  g.lineWidth = 10; g.beginPath(); g.arc(512, 512, 390, 0, 7); g.stroke();
  g.translate(512, 512);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = '#3b1d18';
    g.fillRect(-(i % 5 ? 4 : 13), -470, i % 5 ? 8 : 26, i % 5 ? 30 : 70);
    g.rotate(Math.PI / 30);
  }
  for (const [a, l, w] of [[-0.95, 250, 34], [0.12, 360, 20]]) {
    g.save(); g.rotate(a); g.fillStyle = '#2a1210';
    g.beginPath(); g.moveTo(-w, 40); g.lineTo(0, -l); g.lineTo(w, 40); g.fill(); g.restore();
  }
  g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fill();
  return tex(c);
}

export function softDot() {
  const [c, g] = canvas(128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,220,160,0.6)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c);
}

export function petal() {
  const [c, g] = canvas(512);
  const gr = g.createLinearGradient(0, 0, 512, 512);
  gr.addColorStop(0, '#ffd9c8'); gr.addColorStop(1, '#f0628a');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(256, 480);
  g.bezierCurveTo(20, 330, 80, 40, 220, 40); g.lineTo(256, 110); g.lineTo(292, 40);
  g.bezierCurveTo(432, 40, 492, 330, 256, 480); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 6;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(256, 470); g.quadraticCurveTo(256 + i * 30, 300, 256 + i * 55, 150); g.stroke(); }
  return tex(c);
}

// Kain dengan ujung bawah compang-camping (alpha)
export function tattered(seed, base) {
  const r = rng(seed);
  const t = fabric(seed + 1, base);
  const c = t.image, g = c.getContext('2d');
  g.globalCompositeOperation = 'destination-out';
  for (let x = -20; x < 512; x += 34) {
    g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 20 + r() * 20, 512 - 40 - r() * 110); g.lineTo(x + 54, 512); g.fill();
  }
  t.needsUpdate = true;
  return t;
}

export function cloth(seed, color) {
  const r = rng(seed), S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 5) { g.fillStyle = `rgba(0,0,0,${r() * 0.14})`; g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); }
  g.strokeStyle = 'rgba(255,215,130,0.9)'; g.lineWidth = 34;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(S / 2, S); g.lineTo(S, 0); g.closePath(); g.stroke();
  speckle(g, S, S, r, 5000, 0.2);
  return tex(c);
}
