// Aturan versi coba aksi penuh: waktu nyata dan hitbox lingkaran, tanpa DOM.
// Posisi dalam petak dengan (x, y) sebagai pusat petak, jadi petak x membentang dari x-0.5 sampai x+0.5. Waktu dalam milidetik.
import { CLASSES, ITEMS } from './data.js';
import { each, village } from './desa.js';
import { DIRS, H, T, W, at, distances } from './map.js';
import { hashSeed, weighted } from './rng.js';

/** Semua angka yang menentukan rasa bertarung ada di sini. `speed` dalam petak per detik. */
export const HERO = {
  r: 0.38, speed: 5.5, max: 100, regen: 70, rest: 180,
  slash: { cost: 14, from: 60, to: 160, end: 280, reach: 1.4, half: 1.05, slow: 0.45 },
  roll: { cost: 24, end: 340, safe: 300, speed: 9 },
};
/**
 * Semua siluman mengejar, ancang-ancang selama `windup`, menyerang, lalu lengah selama `rest`.
 * Bidikannya terkunci sesudah `turn`; sejak itu pemain menghindar. `near` adalah jarak mulai menyerang.
 * Nyawa dan luka punya angka sendiri, karena jagoan di arena tidak naik level seperti di goa.
 */
export const FOES = {
  tikus: { r: 0.36, hp: 20, atk: 12, speed: 4.3, near: 1.4, creep: 2.4, turn: 200, windup: 360, strike: 120, dash: 5, rest: 650, reach: 1.8, half: 0.6, push: 0.25, cost: 1, tip: 'Tikus Goa menggigit ke depan' },
  tuyul: { r: 0.32, hp: 14, atk: 8, speed: 5.1, near: 1.3, creep: 3, turn: 180, windup: 300, strike: 100, dash: 5, rest: 500, reach: 1.6, half: 0.6, steal: 30, flee: 1500, push: 0.35, cost: 1, tip: 'Tuyul mencuri staminamu lalu kabur, kalahkan untuk merebutnya' },
  ular: { r: 0.32, hp: 14, atk: 10, speed: 4.6, near: 2.1, turn: 220, windup: 380, strike: 120, dash: 6, rest: 700, reach: 2.5, half: 0.28, poison: 4, push: 0.3, cost: 2, tip: 'Ular Weling mematuk jauh tapi sempit, dan bisanya melukai pelan-pelan' },
  jenglot: { r: 0.32, hp: 21, atk: 8, speed: 4.4, near: 1.4, creep: 2.4, turn: 200, windup: 360, again: 90, strike: 110, dash: 5, rest: 750, reach: 1.7, half: 0.7, poison: 3, push: 0.25, cost: 2, tip: 'Jenglot mencakar dua kali, jangan membalas setelah cakaran pertama' },
  celeng: { r: 0.42, hp: 35, atk: 14, speed: 3.4, near: 5, turn: 400, windup: 560, dash: 11, far: 7, rest: 600, dazed: 1300, push: 0.1, cost: 2, tip: 'Babi Ngepet menyeruduk lurus, buat dia menabrak dinding' },
  pocong: { r: 0.38, hp: 42, atk: 16, speed: 2.8, near: 4.2, turn: 400, windup: 480, strike: 340, rest: 900, reach: 1.2, push: 0.1, cost: 3, tip: 'Pocong melompat ke tempatmu berdiri' },
  leak: { r: 0.38, hp: 21, atk: 12, speed: 2.6, near: 6, turn: 380, windup: 520, far: 14, bolt: { r: 0.18, speed: 8 }, rest: 1000, push: 0.3, cost: 2, tip: 'Leak menyembur api dari jauh, dekati dia' },
  kuyang: { r: 0.38, hp: 35, atk: 13, speed: 3.8, near: 1.9, creep: 1.5, turn: 260, windup: 460, strike: 130, dash: 4, rest: 800, reach: 2.1, half: 0.95, drain: 10, push: 0.2, cost: 3, tip: 'Kuyang menyambar lebar, dan pulih kalau mengenaimu' },
  kunti: { r: 0.38, hp: 35, atk: 16, speed: 3, near: 1.8, creep: 1.5, turn: 320, windup: 540, strike: 130, dash: 5, rest: 900, reach: 2.2, half: 0.8, ghost: true, push: 0.2, cost: 3, tip: 'Kuntilanak menembus tiang, jadi jangan berlindung di baliknya' },
  genderuwo: { r: 0.46, hp: 70, atk: 20, speed: 2.4, near: 1.7, turn: 0, windup: 760, strike: 140, dash: 0, rest: 1200, reach: 2.2, half: Math.PI, fling: 1.8, push: 0, cost: 4, tip: 'Genderuwo menghantam ke segala arah, mundur lalu balas saat dia lengah' },
};
/** Gelombang pembuka mengenalkan siluman satu per satu. Sesudahnya isi gelombang diacak dan terus bertambah. */
const WAVES = [['tikus'], ['tuyul'], ['ular'], ['celeng'], ['jenglot', 'tikus'], ['pocong'], ['leak', 'tikus'], ['kuyang'], ['kunti', 'tuyul'], ['genderuwo']];
export const INTRO = WAVES.length;
const CROWD = 6; // siluman paling banyak sekaligus
const TURNS = 2; // yang boleh menyerang bersamaan, supaya kepungan tetap bisa dibaca
const REST_HEAL = 12; // nyawa yang pulih tiap gelombang selesai
const BUFFER = 180; // tombol yang ditekan sesaat sebelum gerakan selesai tetap dijalankan
const POISON = 700; // jarak antar luka bisa
const BREAK = 1600; // jeda antar gelombang
const HERB = 20; // nyawa dari jamu di jalan buntu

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
/** Tepi arena beserta dindingnya, untuk kamera. */
export const ARENA = { x: [LEFT - 1, LEFT + ROOM[0].length], y: [TOP - 1, TOP + ROOM.length] };

function fresh(seed) {
  const c = CLASSES.pendekar;
  return {
    seed: 'aksi', depth: 1, tiles: null, rng: hashSeed(seed), time: 0, wave: 0, waveAt: 0, clearAt: 0, kills: 0, over: false, events: [], foes: [], bolts: [],
    p: { x: 0, y: 0, r: HERO.r, hp: c.hp, maxhp: c.hp, atk: c.atk + ITEMS[c.weapon].atk, def: c.def + ITEMS[c.armor].def, face: [1, 0], stamina: HERO.max, tired: 0, doing: null, t: 0, next: null, hit: [], moving: false, poison: 0, poisonAt: 0 },
  };
}

export function newDuel(seed = Date.now()) {
  const g = fresh(seed), tiles = g.tiles = new Array(W * H).fill(T.WALL);
  ROOM.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') tiles[at(LEFT + x, TOP + y)] = T.FLOOR; }));
  Object.assign(g.p, { x: LEFT + 3, y: TOP + 4 });
  nextWave(g, EDGE);
  return g;
}

/** Mode jelajah: peta desa malam acak. Tiap tempat berisi satu gelombang, dan kesulitannya berlanjut ke peta berikutnya. */
export function newVillage(seed = Date.now()) {
  const g = fresh(seed);
  g.depth = 0;
  nextVillage(g);
  return g;
}

function nextVillage(g) {
  g.depth++;
  g.map = village(g);
  g.tiles = g.map.tiles;
  g.map.at = g.time;
  g.map.rooms[0].done = true;
  g.bolts = [];
  Object.assign(g.p, g.map.start);
  g.events.push({ t: 'floor' });
}

/**
 * Aturan jelajah: siluman biasa bebas mengejar ke mana saja, jamu memulihkan nyawa, gapura terbuka kalau tidak ada siluman tersisa.
 * Kabut hanya mengurung di tempat bos (`room.boss`). Bosnya sendiri belum ada.
 */
function explore(g) {
  const { p, map } = g;
  if (map.fight) {
    if (g.foes.length) return;
    map.fight = false;
    for (const i of map.fog) g.tiles[i] = T.FLOOR;
    map.fog = [];
  }
  const n = map.rooms.findIndex((r) => p.x - p.r >= r.x - 0.5 && p.x + p.r <= r.x + r.w - 0.5 && p.y - p.r >= r.y - 0.5 && p.y + p.r <= r.y + r.h - 0.5), room = map.rooms[n];
  if (!room) return;
  if (!room.done) {
    room.done = true;
    map.fight = !!room.boss;
    if (room.boss) for (const l of map.lanes) if (l.ends.includes(n)) each(l, (i) => { map.fog.push(i); g.tiles[i] = T.WALL; });
    const spots = [];
    each(room, (i, x, y) => { if (g.tiles[i] === T.FLOOR && !((x - room.x) % 3) && !((y - room.y) % 2)) spots.push({ x, y }); });
    nextWave(g, spots);
    return;
  }
  const close = (o, d) => Math.hypot(o.x - p.x, o.y - p.y) < d, herb = map.herbs.find((o) => close(o, 0.7));
  if (herb && p.hp < p.maxhp) {
    const heal = Math.min(HERB, p.maxhp - p.hp);
    map.herbs.splice(map.herbs.indexOf(herb), 1);
    p.hp += heal;
    g.events.push({ t: 'use' }, { t: 'heal', x: p.x, y: p.y, n: heal });
  }
  if (close(map.gate, 0.5) && !g.foes.length) nextVillage(g);
}

/** Isi gelombang ke-n. */
export function waveFoes(g, n) {
  if (n <= WAVES.length) return WAVES[n - 1];
  const list = [];
  for (let left = n - 5; left > 0 && list.length < CROWD; left -= FOES[list.at(-1)].cost) list.push(weighted(g, Object.keys(FOES).filter((k) => FOES[k].cost <= left), (k) => FOES[k].cost));
  return list;
}

const EDGE = [0, 7, 14].flatMap((x) => [0, 3, 7].map((y) => ({ x: LEFT + x, y: TOP + y })));

/** Siluman muncul di salah satu `spots` yang paling jauh dari jagoan, bergantian. */
function nextWave(g, spots) {
  g.wave++;
  g.waveAt = g.time;
  waveFoes(g, g.wave).forEach((k, i) => {
    const { r, hp, ghost = false } = FOES[k], away = (o) => Math.hypot(o.x - g.p.x, o.y - g.p.y);
    const free = spots.filter((o) => g.foes.every((f) => overlap(f, { ...o, r }) <= 0)), spot = (free.length ? free : spots).reduce((a, b) => (away(b) > away(a) ? b : a));
    g.foes.push({ k, ...spot, r, hp, maxhp: hp, doing: 'muncul', t: 0, rest: 500 + i * 300, aim: [-1, 0], from: null, to: null, len: 0, hit: false, air: false, ghost, loot: 0, combo: false });
    settle(g, g.foes.at(-1)); // pengejar dari tempat lain bisa memenuhi semua titik
    g.events.push({ t: 'alert', ...spot });
  });
}

// ---------------------------------------------------------------- hitbox

const wall = (g, x, y) => g.tiles[at(x, y)] === T.WALL;

/** Dorong lingkaran keluar dari dinding di sekitarnya. */
function unwall(g, b) {
  if (b.ghost) return;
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

const bodies = (g, b) => [g.p, ...g.foes].filter((o) => o !== b && !o.air);
const jammed = (g, b) => bodies(g, b).some((o) => overlap(b, o) > 1e-6);

/** Geser `b` tanpa menembus dinding atau badan lain. Menyerempet badan berarti meluncur di tepinya. */
function shift(g, b, dx, dy) {
  const { x, y } = b;
  b.x += dx; b.y += dy;
  unwall(g, b);
  for (const o of bodies(g, b)) {
    if (overlap(b, o) <= 0) continue;
    const d = Math.hypot(b.x - o.x, b.y - o.y) || 1, gap = b.r + o.r;
    b.x = o.x + ((b.x - o.x) / d) * gap;
    b.y = o.y + ((b.y - o.y) / d) * gap;
    unwall(g, b);
  }
  if (jammed(g, b)) { b.x = x; b.y = y; } // terjepit di antara badan dan dinding
}

/** Pentalkan sedikit demi sedikit, supaya tidak melompati badan atau dinding. */
function knock(g, b, [dx, dy], far) {
  for (let i = 0; i < far; i += 0.1) shift(g, b, dx * 0.1, dy * 0.1);
}

const inWall = (g, b) => { const c = { ...b }; unwall(g, c); return wall(g, Math.round(b.x), Math.round(b.y)) || Math.hypot(c.x - b.x, c.y - b.y) > 1e-6; };

/** Taruh `b` di titik kosong terdekat dari tempatnya sekarang. */
function settle(g, b) {
  const { x, y } = b;
  for (let d = 0; d < 6; d += 0.1) for (let a = 0; a < 6.28; a += 0.39) {
    b.x = x + Math.cos(a) * d; b.y = y + Math.sin(a) * d;
    if (!inWall(g, b) && !jammed(g, b)) return;
  }
}

/** Seberapa jauh `b` bisa meluncur lurus ke `aim` sebelum menyentuh dinding. */
function runway(g, b, aim, far) {
  let len = 0;
  while (len < far && !inWall(g, { r: b.r, x: b.x + aim[0] * (len + 0.1), y: b.y + aim[1] * (len + 0.1) })) len += 0.1;
  return len;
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
  const open = a.ghost || b.ghost || clear(g, a, b); // yang menembus dinding bisa menyerang dan diserang di dalam tiang
  const off = Math.abs(Math.atan2(aim[0] * dy - aim[1] * dx, aim[0] * dx + aim[1] * dy));
  return off <= half + Math.asin(Math.min(1, b.r / (d || 1))) && open;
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
      Object.assign(p, { doing: what, t: 0, hit: [], stamina: p.stamina - cost, tired: HERO.rest });
      if (go) p.face = go;
      g.events.push({ t: what === 'tebas' ? 'slash' : 'roll', x: p.x, y: p.y });
    }
  }
  if (p.doing) p.tired = HERO.rest;
  else if ((p.tired -= dt) <= 0) p.stamina = Math.min(HERO.max, p.stamina + HERO.regen * s);

  const rolling = p.doing === 'guling', [vx, vy] = rolling ? p.face : go || [0, 0];
  const v = rolling ? HERO.roll.speed : HERO.speed * (p.doing ? HERO.slash.slow : 1);
  p.moving = !!go && !rolling;
  shift(g, p, vx * v * s, vy * v * s);

  if (p.doing !== 'tebas' || p.t < HERO.slash.from || p.t >= HERO.slash.to) return;
  for (const f of g.foes.filter((o) => !o.air && !p.hit.includes(o) && touches(g, p, p.face, HERO.slash, o))) { p.hit.push(f); hurtFoe(g, f); }
}

function hurtFoe(g, f) {
  f.hp -= g.p.atk;
  g.events.push({ t: 'hit', x: f.x, y: f.y, n: g.p.atk });
  if (f.hp > 0) return knock(g, f, g.p.face, FOES[f.k].push);
  g.events.push({ t: 'die', x: f.x, y: f.y, k: f.k });
  g.foes.splice(g.foes.indexOf(f), 1);
  g.kills++;
  g.p.stamina = Math.min(HERO.max, g.p.stamina + f.loot);
  if (g.foes.length) return;
  const { p } = g, n = Math.min(REST_HEAL, p.maxhp - p.hp);
  g.clearAt = g.time;
  p.hp += n;
  if (n) g.events.push({ t: 'heal', x: p.x, y: p.y, n });
}

/** Serangan mengenai jagoan, kecuali ia sedang kebal di awal gulingan. */
function hurtHero(g, atk) {
  const { p } = g, n = Math.max(1, atk - p.def);
  if (p.doing === 'guling' && p.t < HERO.roll.safe) { g.events.push({ t: 'miss', x: p.x, y: p.y }); return false; }
  p.hp = Math.max(0, p.hp - n);
  g.events.push({ t: 'ouch', x: p.x, y: p.y, n });
  if (!p.hp && !g.over) { g.over = true; g.events.push({ t: 'dead' }); }
  return true;
}

// ---------------------------------------------------------------- siluman

/** Arah ke jagoan; kalau terhalang tiang, lewat petak terdekat yang memutarinya. */
function toHero(g, f) {
  const { p } = g;
  if (f.ghost || clear(g, f, p)) return unit(p.x - f.x, p.y - f.y);
  const open = (x, y) => !wall(g, x, y), X = Math.round(f.x), Y = Math.round(f.y);
  const dist = distances(Math.round(p.x), Math.round(p.y), open);
  const [dx, dy] = DIRS.filter(([a, b]) => open(X + a, Y + b) && open(X + a, Y) && open(X, Y + b))
    .reduce((a, b) => (dist[at(X + b[0], Y + b[1])] < dist[at(X + a[0], Y + a[1])] ? b : a));
  return unit(X + dx - f.x, Y + dy - f.y);
}

/** Terkaman berbentuk kipas, atau lingkaran penuh. Akibat tambahannya diatur angka di FOES. */
function fanStrike(g, f, d, s) {
  const { p } = g;
  // Dihitung dari titik awal terkaman, supaya persis sama dengan aba-aba yang terlihat.
  if (!f.hit && touches(g, f.from, f.aim, d, p)) {
    f.hit = true;
    if (hurtHero(g, d.atk)) {
      if (d.poison) { p.poison = Math.max(p.poison, d.poison); p.poisonAt = g.time + POISON; }
      if (d.drain) { const n = Math.min(d.drain, f.maxhp - f.hp); f.hp += n; if (n) g.events.push({ t: 'heal', x: f.x, y: f.y, n }); }
      if (d.steal) { const n = Math.min(d.steal, p.stamina); p.stamina -= n; f.loot += n; g.events.push({ t: 'coin' }); }
      if (d.fling) knock(g, p, unit(p.x - f.x, p.y - f.y) || f.aim, d.fling);
    }
  }
  shift(g, f, f.aim[0] * d.dash * s, f.aim[1] * d.dash * s);
  return f.t >= d.strike && d.rest;
}

/** Siluman yang serangannya bukan kipas. Seperti fanStrike, kembalikan lama lengahnya begitu selesai. */
const STRIKE = {
  celeng(g, f, d, s) {
    const { x, y } = f, by = d.dash * s;
    if (overlap(f, g.p) > -0.08) {
      if (hurtHero(g, d.atk)) knock(g, g.p, f.aim, 0.8);
      return d.rest;
    }
    shift(g, f, f.aim[0] * by, f.aim[1] * by);
    if (Math.hypot(f.x - f.from.x, f.y - f.from.y) >= f.len - 0.1) {
      if (f.len >= d.far) return d.rest;
      g.events.push({ t: 'bonk', x: f.x, y: f.y });
      return d.dazed;
    }
    return (f.x - x) * f.aim[0] + (f.y - y) * f.aim[1] < by * 0.6 && d.rest; // tertahan siluman lain
  },
  pocong(g, f, d) {
    const part = Math.min(1, f.t / d.strike);
    f.air = part < 1;
    f.x = f.from.x + (f.to.x - f.from.x) * part; f.y = f.from.y + (f.to.y - f.from.y) * part;
    if (f.air) return false;
    g.events.push({ t: 'slam', cells: [[f.to.x, f.to.y]] });
    if (Math.hypot(g.p.x - f.to.x, g.p.y - f.to.y) - g.p.r <= d.reach) hurtHero(g, d.atk);
    settle(g, f);
    return d.rest;
  },
  leak(g, f, d) {
    g.bolts.push({ x: f.x, y: f.y, r: d.bolt.r, aim: f.aim, atk: d.atk, speed: d.bolt.speed });
    g.events.push({ t: 'spit' });
    return d.rest;
  },
};

function foeStep(g, f, dt) {
  const { p } = g, d = FOES[f.k], s = dt / 1000, become = (doing) => Object.assign(f, { doing, t: 0, hit: false });
  const walk = (dir, v) => shift(g, f, dir[0] * v * s, dir[1] * v * s), gap = Math.hypot(p.x - f.x, p.y - f.y);
  f.t += dt;
  if (f.doing === 'kejar') {
    const sees = f.ghost || clear(g, f, p), busy = g.foes.filter((o) => o.doing === 'ancang' || o.doing === 'serang').length;
    f.aim = toHero(g, f) || f.aim;
    if (sees && gap <= d.near && busy < TURNS) { become('ancang'); g.events.push({ t: 'windup' }); }
    else if (!sees || gap > d.near * 0.9) walk(f.aim, d.speed);
  }
  if (f.doing === 'ancang') {
    if (f.t < d.turn) {
      f.aim = unit(p.x - f.x, p.y - f.y) || f.aim;
      if (d.creep) walk(f.aim, d.creep);
      if (d.far) f.len = runway(g, d.bolt ? { ...f, r: d.bolt.r } : f, f.aim, d.far);
      const reach = Math.min(1, d.near / gap);
      f.to = { x: f.x + (p.x - f.x) * reach, y: f.y + (p.y - f.y) * reach };
    }
    if (f.t >= d.windup) { become('serang'); f.from = { x: f.x, y: f.y, ghost: f.ghost }; }
  } else if (f.doing === 'serang') {
    const rest = (STRIKE[f.k] || fanStrike)(g, f, d, s);
    if (!rest) return;
    f.combo = !!d.again && !f.combo;
    if (f.combo) { become('ancang'); f.t = d.again; g.events.push({ t: 'windup' }); } // cakaran kedua, ancang-ancangnya lebih pendek
    else { become(f.loot && d.flee ? 'kabur' : 'lengah'); f.rest = rest; }
  } else if (f.doing === 'kabur') {
    f.aim = unit(f.x - p.x, f.y - p.y) || f.aim;
    walk(f.aim, d.speed);
    if (f.t >= d.flee) become('kejar');
  } else if ((f.doing === 'lengah' || f.doing === 'muncul') && f.t >= f.rest) become('kejar');
}

/** Bisa melukai sedikit demi sedikit, tapi tidak pernah menghabisi. */
function poisonStep(g) {
  const { p } = g;
  if (!p.poison || g.time < p.poisonAt) return;
  p.poison--;
  p.poisonAt = g.time + POISON;
  if (p.hp <= 1) return;
  p.hp--;
  g.events.push({ t: 'bitten', x: p.x, y: p.y, n: 1 });
}

function boltStep(g, dt) {
  g.bolts = g.bolts.filter((b) => {
    b.x += (b.aim[0] * b.speed * dt) / 1000; b.y += (b.aim[1] * b.speed * dt) / 1000;
    if (wall(g, Math.round(b.x), Math.round(b.y))) return false;
    // Yang berguling dilewati apinya, jadi bola api hanya habis kalau benar-benar kena.
    if (overlap(b, g.p) <= 0 || (b.hit && g.p.doing === 'guling')) return true;
    b.hit = true;
    return !hurtHero(g, b.atk);
  });
}

/** Majukan permainan `dt` milidetik. `dir` [x, y] adalah arah tombol yang ditahan. Isi g.events diambil pemanggil. */
export function step(g, dir, dt) {
  // Langkah kecil supaya bingkai yang tersendat tidak membuat apa pun menembus badan atau dinding.
  while (dt > 0 && !g.over) {
    const ms = Math.min(dt, 8);
    dt -= ms;
    g.time += ms;
    heroStep(g, dir, ms);
    for (const f of [...g.foes]) if (!g.over) foeStep(g, f, ms);
    if (!g.over) { boltStep(g, ms); poisonStep(g); }
    if (g.over) return;
    if (g.map) explore(g);
    else if (!g.foes.length && g.time - g.clearAt >= BREAK) nextWave(g, EDGE);
  }
}
