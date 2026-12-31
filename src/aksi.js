// Aturan versi coba aksi penuh: waktu nyata dan hitbox lingkaran, tanpa DOM.
// Posisi dalam petak dengan (x, y) sebagai pusat petak, jadi petak x membentang dari x-0.5 sampai x+0.5. Waktu dalam milidetik.
import { CLASSES, ITEMS, MONSTERS } from './data.js';
import { DIRS, H, T, W, at, distances } from './map.js';

/** Semua angka yang menentukan rasa bertarung ada di sini. `speed` dalam petak per detik. */
export const HERO = {
  r: 0.38, speed: 5.5, max: 100, regen: 70, rest: 180,
  slash: { cost: 14, from: 60, to: 160, end: 280, reach: 1.4, half: 1.05, slow: 0.45 },
  roll: { cost: 24, end: 340, safe: 300, speed: 9 },
};
export const RAT = {
  r: 0.36, speed: 4.3, near: 1.4, creep: 2.4, turn: 200, windup: 360, strike: 120, dash: 5, rest: 650, reach: 1.8, half: 0.6,
};
const BUFFER = 180; // tombol yang ditekan sesaat sebelum gerakan selesai tetap dijalankan
const RESPAWN = 1300;

const ROOM = [
  '...............',
  '...............',
  '...#.......#...',
  '...............',
  '...............',
  '...#.......#...',
  '...............',
  '...............',
];
const LEFT = 14, TOP = 10;

export function newDuel() {
  const c = CLASSES.pendekar, tiles = new Array(W * H).fill(T.WALL);
  ROOM.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') tiles[at(LEFT + x, TOP + y)] = T.FLOOR; }));
  const g = {
    seed: 'aksi', depth: 1, tiles, time: 0, kills: 0, over: false, events: [], rat: null, ratAt: 0,
    p: { x: LEFT + 3, y: TOP + 4, r: HERO.r, hp: c.hp, maxhp: c.hp, atk: c.atk + ITEMS[c.weapon].atk, def: c.def + ITEMS[c.armor].def, face: [1, 0], stamina: HERO.max, tired: 0, doing: null, t: 0, next: null, moving: false },
  };
  spawn(g);
  return g;
}

/** Tikus baru muncul di sisi ruangan yang jauh dari jagoan. */
function spawn(g) {
  const { hp } = MONSTERS.tikus;
  g.rat = { x: g.p.x < LEFT + 7 ? LEFT + 13 : LEFT + 1, y: TOP + 4, r: RAT.r, hp, maxhp: hp, doing: 'kejar', t: 0, aim: [-1, 0], from: null, hit: false };
  g.events.push({ t: 'alert', x: g.rat.x, y: g.rat.y });
}

// ---------------------------------------------------------------- hitbox

const wall = (g, x, y) => g.tiles[at(x, y)] === T.WALL;

/** Dorong lingkaran keluar dari dinding di sekitarnya. */
function unwall(g, b) {
  const X = Math.round(b.x), Y = Math.round(b.y);
  // Sisi dulu baru pojok, supaya meluncur di dinding rata tidak tersangkut di sambungan petak.
  for (const [dx, dy] of DIRS) {
    if (!wall(g, X + dx, Y + dy)) continue;
    const nx = Math.max(X + dx - 0.5, Math.min(b.x, X + dx + 0.5)), ny = Math.max(Y + dy - 0.5, Math.min(b.y, Y + dy + 0.5));
    const d = Math.hypot(b.x - nx, b.y - ny);
    if (d >= b.r || !d) continue;
    b.x = nx + ((b.x - nx) / d) * b.r;
    b.y = ny + ((b.y - ny) / d) * b.r;
  }
}

const overlap = (a, b) => a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y);

/** Geser `b` tanpa menembus dinding atau badan `other`. Menyerempet badan berarti meluncur di tepinya. */
function shift(g, b, dx, dy, other) {
  const { x, y } = b;
  b.x += dx; b.y += dy;
  unwall(g, b);
  if (!other || overlap(b, other) <= 0) return;
  const d = Math.hypot(b.x - other.x, b.y - other.y) || 1, gap = b.r + other.r;
  b.x = other.x + ((b.x - other.x) / d) * gap;
  b.y = other.y + ((b.y - other.y) / d) * gap;
  unwall(g, b);
  if (overlap(b, other) > 1e-6) { b.x = x; b.y = y; } // terjepit di antara badan dan dinding
}

/** Garis lurus dari a ke b tidak terhalang dinding. */
function clear(g, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 10);
  for (let i = 1; i < n; i++) if (wall(g, Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n))) return false;
  return true;
}

/** Apakah tebasan berbentuk kipas dari `a` ke arah `aim` menyentuh lingkaran badan `b`. */
export function touches(g, a, aim, { reach, half }, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d - b.r > reach) return false;
  const off = Math.abs(Math.atan2(aim[0] * dy - aim[1] * dx, aim[0] * dx + aim[1] * dy));
  return off <= half + Math.asin(Math.min(1, b.r / (d || 1))) && clear(g, a, b);
}

const unit = (x, y) => { const d = Math.hypot(x, y); return d ? [x / d, y / d] : null; };

// ---------------------------------------------------------------- jagoan

/** Catat tombol 'tebas' atau 'guling'. Dijalankan di langkah berikutnya, atau begitu gerakan sekarang selesai. */
export function press(g, what) {
  if (!g.over) g.p.next = { what, until: g.time + BUFFER };
}

function heroStep(g, dir, dt) {
  const { p } = g, go = unit(...dir), s = dt / 1000;
  if (go) p.face = p.doing ? p.face : go;
  p.t += dt;
  if (p.doing && p.t >= HERO[p.doing === 'tebas' ? 'slash' : 'roll'].end) p.doing = null;
  if (p.next && g.time > p.next.until) p.next = null;
  // Guling boleh memotong ekor tebasan, jadi menyerang tidak mengunci badan.
  if (p.next && (!p.doing || (p.next.what === 'guling' && p.doing === 'tebas' && p.t >= HERO.slash.to))) {
    const { what } = p.next, { cost } = HERO[what === 'tebas' ? 'slash' : 'roll'];
    p.next = null;
    if (p.stamina < cost) g.events.push({ t: 'tired', x: p.x, y: p.y });
    else {
      Object.assign(p, { doing: what, t: 0, hit: false, stamina: p.stamina - cost, tired: HERO.rest });
      if (go) p.face = go;
      g.events.push({ t: what === 'tebas' ? 'slash' : 'roll', x: p.x, y: p.y });
    }
  }
  if (p.doing) p.tired = HERO.rest;
  else if ((p.tired -= dt) <= 0) p.stamina = Math.min(HERO.max, p.stamina + HERO.regen * s);

  const rolling = p.doing === 'guling', [vx, vy] = rolling ? p.face : go || [0, 0];
  const v = rolling ? HERO.roll.speed : HERO.speed * (p.doing ? HERO.slash.slow : 1);
  p.moving = !!go && !rolling;
  shift(g, p, vx * v * s, vy * v * s, g.rat);

  if (p.doing === 'tebas' && !p.hit && g.rat && p.t >= HERO.slash.from && p.t < HERO.slash.to && touches(g, p, p.face, HERO.slash, g.rat)) {
    p.hit = true;
    hurtRat(g);
  }
}

function hurtRat(g) {
  const { p, rat } = g, n = Math.max(1, p.atk - MONSTERS.tikus.def);
  rat.hp -= n;
  g.events.push({ t: 'hit', x: rat.x, y: rat.y, n });
  if (rat.hp > 0) return shift(g, rat, p.face[0] * 0.25, p.face[1] * 0.25, p);
  g.events.push({ t: 'die', x: rat.x, y: rat.y, k: 'tikus' });
  g.rat = null;
  g.ratAt = g.time + RESPAWN;
  g.kills++;
}

// ---------------------------------------------------------------- tikus

/** Arah ke jagoan; kalau terhalang tiang, lewat petak terdekat yang memutarinya. */
function toHero(g) {
  const { p, rat } = g;
  if (clear(g, rat, p)) return unit(p.x - rat.x, p.y - rat.y);
  const open = (x, y) => !wall(g, x, y), X = Math.round(rat.x), Y = Math.round(rat.y);
  const dist = distances(Math.round(p.x), Math.round(p.y), open);
  const [dx, dy] = DIRS.filter(([a, b]) => open(X + a, Y + b) && open(X + a, Y) && open(X, Y + b))
    .reduce((a, b) => (dist[at(X + b[0], Y + b[1])] < dist[at(X + a[0], Y + a[1])] ? b : a));
  return unit(X + dx - rat.x, Y + dy - rat.y);
}

function ratStep(g, dt) {
  const { p, rat } = g, s = dt / 1000, become = (doing) => Object.assign(rat, { doing, t: 0, hit: false });
  const walk = (dir, v) => shift(g, rat, dir[0] * v * s, dir[1] * v * s, p);
  rat.t += dt;
  if (rat.doing === 'kejar') {
    rat.aim = toHero(g) || rat.aim;
    if (Math.hypot(p.x - rat.x, p.y - rat.y) <= RAT.near && clear(g, rat, p)) { become('ancang'); g.events.push({ t: 'windup' }); } else walk(rat.aim, RAT.speed);
  } else if (rat.doing === 'ancang') {
    // Awalnya masih membidik; sesudah `turn` arahnya terkunci, dan saat itulah pemain menghindar.
    if (rat.t < RAT.turn) { rat.aim = unit(p.x - rat.x, p.y - rat.y) || rat.aim; walk(rat.aim, RAT.creep); }
    if (rat.t >= RAT.windup) { become('serang'); rat.from = { x: rat.x, y: rat.y }; }
  } else if (rat.doing === 'serang') {
    // Dihitung dari titik awal terkaman, supaya persis sama dengan aba-aba yang terlihat.
    if (!rat.hit && touches(g, rat.from, rat.aim, RAT, p)) {
      rat.hit = true;
      if (p.doing === 'guling' && p.t < HERO.roll.safe) g.events.push({ t: 'miss', x: p.x, y: p.y });
      else {
        const n = Math.max(1, MONSTERS.tikus.atk - p.def);
        p.hp = Math.max(0, p.hp - n);
        g.events.push({ t: 'ouch', x: p.x, y: p.y, n });
        if (!p.hp) { g.over = true; g.events.push({ t: 'dead' }); }
      }
    }
    walk(rat.aim, RAT.dash);
    if (rat.t >= RAT.strike) become('lengah');
  } else if (rat.t >= RAT.rest) become('kejar');
}

/** Majukan permainan `dt` milidetik. `dir` [x, y] adalah arah tombol yang ditahan. Isi g.events diambil pemanggil. */
export function step(g, dir, dt) {
  // Langkah kecil supaya bingkai yang tersendat tidak membuat apa pun menembus badan atau dinding.
  while (dt > 0 && !g.over) {
    const ms = Math.min(dt, 8);
    dt -= ms;
    g.time += ms;
    heroStep(g, dir, ms);
    if (g.rat) ratStep(g, ms);
    else if (g.time >= g.ratAt) spawn(g);
  }
}
