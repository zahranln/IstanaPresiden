// Gambar desa malam: tanah, hutan, rumah, dan cahayanya. Semua ukuran dalam piksel seni, A piksel per petak.
import { each } from './desa.js';
import { H, T, W, at } from './map.js';
import { hashSeed, rand } from './rng.js';

const A = 12;

/** Lukis seluruh peta ke `c`, lalu kembalikan lampunya sebagai [x, y, jari-jari, terang]. */
export function paintVillage(c, map) {
  const dice = { rng: hashSeed(`${map.gate.x}:${map.gate.y}:${map.start.x}`) }, R = (n = 1) => rand(dice) * n, any = (list) => list[Math.floor(R(list.length))];
  const dot = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const lamps = [], path = new Set(), taken = new Set(), corn = new Set();
  for (const l of map.lanes) each(l, (i) => path.add(i));
  for (const o of map.props) each(o, (i) => taken.add(i));
  for (const r of map.rooms) if (r.k === 'kebun') each(r, (i, x, y) => { if (y < r.y + 3 && x > r.x && x < r.x + r.w - 1) corn.add(i); });

  c.clearRect(0, 0, W * A, H * A);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y), ground = map.tiles[i] === T.FLOOR || path.has(i) || taken.has(i), dirt = path.has(i);
    dot(x * A, y * A, A, A, !ground ? '#1c3122' : dirt ? '#6b5539' : '#3f5a35');
    for (let n = 0; n < 6; n++) dot(x * A + R(10), y * A + R(11), 1 + (R() > 0.5), 1, !ground ? '#16281c' : any(dirt ? ['#7d6545', '#58452e'] : ['#4d6b3e', '#35502e', '#5b7a45']));
    if (corn.has(i) && !taken.has(i) && x % 2) { // jagung hanya hiasan, bisa dilewati
      dot(x * A + 5, y * A + 3, 1, 8, '#6f9a45'); dot(x * A + 3, y * A + 5, 5, 1, '#84b552'); dot(x * A + 6, y * A + 4, 2, 2, '#f2bd42');
    }
  }

  const tree = (X, Y) => {
    dot(X + 5, Y + 11, 3, 6, '#4a3220');
    const col = any(['#1f4a2e', '#275838', '#1a3f2a']);
    dot(X, Y + 3, 13, 8, col); dot(X + 2, Y, 9, 13, col);
    dot(X + 3, Y + 1, 5, 2, '#3d7a48'); dot(X + 1, Y + 5, 3, 2, '#33693f'); dot(X + 8, Y + 7, 3, 2, '#12301f');
  };
  const DRAW = {
    rumah(X, Y) {
      Y -= 8;
      dot(X - 1, Y + 30, 50, 3, '#0005'); dot(X + 3, Y + 14, 42, 16, '#7a5a38');
      for (let i = 4; i < 44; i += 4) dot(X + i, Y + 15, 1, 15, '#5c4128');
      for (let i = 0; i < 15; i++) dot(X + 7 - (i >> 1), Y + i, 34 + (i >> 1) * 2, 1, i % 3 ? '#8a5a34' : '#5e3a20');
      dot(X + 20, Y + 18, 8, 12, '#2a1810');
      for (const w of [8, 33]) { dot(X + w, Y + 18, 7, 6, '#ffd45e'); dot(X + w + 3, Y + 18, 1, 6, '#5c4128'); lamps.push([X + w + 3, Y + 24, 32, 0.9]); }
    },
    gapura(X, Y) {
      Y -= 6;
      dot(X + 10, Y + 10, 16, 20, '#1a1420');
      for (const [p, d] of [[0, 1], [26, -1]]) {
        dot(X + p, Y + 9, 10, 21, '#8b4f3a'); dot(X + p + 2 + d, Y, 6, 9, '#8b4f3a');
        dot(X + p - 1, Y + 7, 12, 3, '#a86248'); dot(X + p + 1 + d, Y + 2, 8, 2, '#a86248'); dot(X + p, Y + 26, 10, 1, '#5e3426');
        lamps.push([X + p + 5, Y + 6, 36, 0.9]);
      }
    },
    sumur(X, Y) {
      dot(X - 1, Y + 11, 15, 2, '#0005'); dot(X, Y + 4, 12, 8, '#807a72'); dot(X + 2, Y + 5, 8, 4, '#16303c');
      dot(X, Y - 5, 1, 10, '#5c4128'); dot(X + 11, Y - 5, 1, 10, '#5c4128'); dot(X - 2, Y - 8, 16, 3, '#8a5a34');
    },
    nisan(X, Y) {
      dot(X + 1, Y + 11, 11, 1, '#0005'); dot(X + 2, Y + 2, 8, 9, '#8d888c'); dot(X + 3, Y + 1, 6, 1, '#a7a2a6'); dot(X + 4, Y + 4, 4, 1, '#55505a'); dot(X + 4, Y + 6, 3, 1, '#55505a');
    },
    pohon: (X, Y) => tree(X, Y - 6),
  };
  // Baris demi baris, supaya yang di depan menutupi yang di belakang.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) if (map.tiles[at(x, y)] === T.WALL && !path.has(at(x, y)) && !taken.has(at(x, y))) tree(x * A + R(3) - 1, y * A - 6 + R(3));
    for (const o of map.props) if (o.y === y) DRAW[o.k](o.x * A, o.y * A);
  }
  return lamps;
}

const dark = typeof document === 'undefined' ? null : document.createElement('canvas');
/** Gelap malam seukuran layar dalam piksel seni, dilubangi tiap lampu. Koordinat lampu sudah dalam piksel layar itu. */
export function night(w, h, lamps) {
  if (dark.width !== w || dark.height !== h) { dark.width = w; dark.height = h; }
  const c = dark.getContext('2d');
  const glow = (x, y, r, from, half) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, from); g.addColorStop(0.5, half); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(8,14,44,.7)'; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-out';
  for (const [x, y, r, a] of lamps) glow(x, y, r, `rgba(0,0,0,${a})`, `rgba(0,0,0,${a * 0.7})`);
  c.globalCompositeOperation = 'source-over';
  for (const [x, y, r] of lamps) glow(x, y, r * 0.8, 'rgba(255,150,50,.2)', 'rgba(255,150,50,.07)');
  return dark;
}
