// Aturan game. Tidak menyentuh DOM, dan seluruh state berupa JSON polos
// sehingga save game cukup JSON.stringify(g).
import { chance, hashSeed, int, pick, rand, shuffle, weighted } from './rng.js';
import { BAG_SIZE, CLASSES, ELITES, ITEMS, LAST_DEPTH, MONSTERS, OFFERS, PERKS, deepScale, floorInfo, offerPrice, petStats, xpFor } from './data.js';
import { DIRS, H, T, W, at, distances, fov, generate, inside } from './map.js';

export const VERSION = 1;
const SIGHT = 8;
export const MIDBOSS_DEPTH = 4;
const ALTAR_DEPTHS = [2, 4, 6];
export const KI_MAX = 100;
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const same = (a, b) => a.x === b.x && a.y === b.y;

// ---------------------------------------------------------------- awal game

export function newGame({ cls = 'pendekar', seed = String(Date.now()), daily = false } = {}) {
  const c = CLASSES[cls];
  const g = {
    v: VERSION, seed, daily, rng: hashSeed(seed), depth: 0, turn: 0, kills: 0, nextId: 1,
    log: [], events: [], over: null, perks: null, ally: null, slain: {}, offered: 0, saved: 0,
    p: {
      x: 0, y: 0, cls, hp: c.hp, maxhp: c.hp, atk: c.atk, def: c.def, crit: c.crit, dodge: c.dodge,
      power: 1, haste: 0, regen: 0, level: 1, xp: 0, gold: 0, cd: 0, poison: 0, hidden: 0, ki: 0, fury: 0,
      weapon: { k: c.weapon, plus: 0 }, armor: { k: c.armor, plus: 0 }, charm: null,
      bag: c.bag.map((i) => ({ ...i })),
    },
  };
  say(g, 'Mustika desa dicuri Buto Ijo. Rebut kembali dari lantai 8.', 'penting');
  enterFloor(g);
  return g;
}

function enterFloor(g) {
  g.depth++;
  const arena = g.depth === LAST_DEPTH, deep = g.depth > LAST_DEPTH;
  const map = generate(g, { arena, theme: floorInfo(g.depth).theme });
  Object.assign(g, { tiles: map.tiles, explored: new Array(W * H).fill(0), monsters: [], items: [], props: [], danger: [], shop: null });
  [g.p.x, g.p.y] = map.start;
  if (g.ally) [g.ally.x, g.ally.y] = beside(g);
  const spot = (roomFilter = () => true) => freeSpot(g, map.rooms.filter((r, i) => roomFilter(i)));

  if (arena) {
    const boss = spawn(g, 'buto', ...map.end);
    boss.awake = false;
  } else {
    const count = 4 + Math.floor(Math.min(g.depth, 11) * 1.1) + int(g, 0, 2);
    for (let n = 0; n < count; n++) {
      const s = spot((i) => i !== 0);
      if (!s) continue;
      const k = rollMonster(g);
      const m = spawn(g, k, ...s);
      if (g.depth > 1 && chance(g, 0.06 + Math.min(g.depth, 14) * 0.01)) promote(g, m);
      if (k === 'tikus') for (const [dx, dy] of DIRS) if (free(g, s[0] + dx, s[1] + dy) && chance(g, 0.2)) { spawn(g, k, s[0] + dx, s[1] + dy); break; }
    }
    const loot = 3 + int(g, 0, 1);
    for (let n = 0; n < loot; n++) drop(g, rollItem(g), spot());
    for (let n = 0; n < 3; n++) drop(g, { k: 'kepeng', n: int(g, 5, 10) + g.depth * 3 }, spot());
    const chest = spot((i) => i !== 0);
    if (chest) g.props.push({ k: 'peti', x: chest[0], y: chest[1] });
    if (g.depth > 2) for (let n = 0; n < Math.min(g.depth, 10); n++) {
      const s = spot((i) => i !== 0);
      if (s && roomy(g, ...s)) g.tiles[at(...s)] = T.TRAP;
    }
    // Di Goa Tanpa Dasar, tiap empat lantai ada penjaga tangga bergantian.
    if (g.depth === MIDBOSS_DEPTH || (deep && g.depth % 4 === 0)) {
      const s = freeNear(g, ...map.end);
      if (s) spawn(g, g.depth % 8 === 0 ? 'buto' : 'blorong', ...s);
    }
    if (ALTAR_DEPTHS.includes(g.depth) || (deep && g.depth % 4 === 2)) {
      const s = roomySpot(g, spot((i) => i !== 0 && i !== map.endRoom));
      if (s) g.props.push({ k: 'sesajen', x: s[0], y: s[1] });
    }
    if (g.depth === 3 || g.depth === 5 || g.depth === 6 || (deep && g.depth % 3 === 0)) {
      const s = roomySpot(g, spot((i) => i !== 0));
      if (s) {
        g.props.push({ k: 'warga', x: s[0], y: s[1] });
        for (let n = 0; n < 2; n++) { const near = freeNear(g, ...s); if (near) spawn(g, rollMonster(g), ...near); }
      }
    }
    if (g.depth === 3 || g.depth === 5 || g.depth === 7 || (deep && g.depth % 2)) openShop(g, spot((i) => i !== 0 && i !== map.endRoom));
  }
  say(g, `Lantai ${g.depth}: ${floorInfo(g.depth).name}.`, 'penting');
  g.events.push({ t: 'floor' });
  look(g);
}

// Petak yang dikelilingi lantai; menaruh sesuatu di sini tidak pernah menutup jalan.
const roomy = (g, x, y) => DIRS.every(([dx, dy]) => g.tiles[at(x + dx, y + dy)] === T.FLOOR || g.tiles[at(x + dx, y + dy)] === T.WATER);

/** Pakai `s` kalau lapang; kalau tidak, cari petak lapang lain. */
function roomySpot(g, s) {
  for (let n = 0; n < 40 && s && !roomy(g, ...s); n++) s = freeSpot(g);
  return s && roomy(g, ...s) ? s : null;
}
const freeNear = (g, x, y) => DIRS.map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => free(g, a, b));
const beside = (g) => freeNear(g, g.p.x, g.p.y) || freeSpot(g);

function openShop(g, s) {
  s = roomySpot(g, s);
  if (!s) return;
  g.props.push({ k: 'mbok', x: s[0], y: s[1] });
  const gear = rollGear(g, 1);
  g.shop = [{ k: 'jamu', n: 1, price: ITEMS.jamu.price }, { k: 'jamu', n: 1, price: ITEMS.jamu.price + 10 }];
  for (const k of shuffle(g, ['sakti', 'airsuci', 'kemenyan', 'asah', 'benang', 'halimun']).slice(0, 2)) g.shop.push({ k, n: 1, price: ITEMS[k].price });
  g.shop.push({ ...gear, price: 35 + ITEMS[gear.k].tier * 14 + gear.plus * 12 });
}

function freeSpot(g, rooms) {
  for (let tries = 0; tries < 200; tries++) {
    const r = rooms ? pick(g, rooms) : { x: 1, y: 1, w: W - 2, h: H - 2 };
    if (!r) return null;
    const x = int(g, r.x, r.x + r.w - 1), y = int(g, r.y, r.y + r.h - 1);
    const tile = g.tiles[at(x, y)];
    if ((tile === T.FLOOR || tile === T.WATER) && free(g, x, y) && !g.items.some((i) => i.x === x && i.y === y)) return [x, y];
  }
  return null;
}

function rollMonster(g) {
  const depth = Math.min(g.depth, LAST_DEPTH);
  const list = Object.keys(MONSTERS).filter((k) => MONSTERS[k].depth[0] <= depth && MONSTERS[k].depth[1] >= depth);
  return weighted(g, list, (k) => MONSTERS[k].w);
}

function rollGear(g, bonus = 0) {
  const level = g.depth + bonus;
  const list = Object.keys(ITEMS).filter((k) => ITEMS[k].slot && ITEMS[k].tier > 0 && ITEMS[k].tier <= level);
  const k = weighted(g, list, (key) => 1 / (1 + Math.max(0, level - ITEMS[key].tier - 1)));
  return { k, plus: ITEMS[k].slot === 'charm' ? 0 : int(g, 0, g.depth > LAST_DEPTH ? Math.floor(level / 3) : Math.min(3, Math.floor(level / 3))) };
}

function rollItem(g) {
  if (chance(g, 0.28)) return rollGear(g);
  const list = Object.keys(ITEMS).filter((k) => ITEMS[k].w);
  return { k: weighted(g, list, (k) => ITEMS[k].w), n: 1 };
}

function spawn(g, k, x, y) {
  const hp = Math.round(MONSTERS[k].hp * deepScale(g.depth));
  const m = { id: g.nextId++, k, x, y, hp, maxhp: hp, pow: deepScale(g.depth), energy: 0, awake: false, stun: 0, lost: 0 };
  g.monsters.push(m);
  return m;
}

export function promote(g, m, kind = pick(g, Object.keys(ELITES))) {
  m.elite = kind;
  m.hp = m.maxhp = Math.round(m.maxhp * ELITES[kind].hp);
}

/** Angka tempur satu siluman, sudah termasuk kedalaman dan julukannya. */
export function foe(m) {
  const d = MONSTERS[m.k], e = ELITES[m.elite], pow = m.pow || 1;
  return {
    name: e ? `${d.name} ${e.name}` : d.name,
    atk: Math.round(d.atk * pow * (e?.atk || 1)),
    def: d.def + (e?.def || 0) + Math.floor((pow - 1) * 4),
    speed: d.speed * (e?.speed || 1),
  };
}

function drop(g, item, s) {
  if (s) g.items.push({ ...item, x: s[0], y: s[1] });
}

// ---------------------------------------------------------------- pertanyaan

export const monsterAt = (g, x, y) => g.monsters.find((m) => m.x === x && m.y === y);
export const propAt = (g, x, y) => g.props.find((p) => p.x === x && p.y === y);
export const isStack = (i) => !ITEMS[i.k]?.slot;
export const itemName = (i) => (i.k === 'kepeng' ? `${i.n} kepeng` : i.k === 'mustika' ? 'Mustika Desa' : ITEMS[i.k].name + (i.plus ? ` +${i.plus}` : ''));

/** Mbok, altar sesajen, dan warga tawanan tidak bisa dilewati. */
export const solidAt = (g, x, y) => { const p = propAt(g, x, y); return p && p.k !== 'peti' ? p : null; };
export const allyAt = (g, x, y) => (g.ally && g.ally.x === x && g.ally.y === y ? g.ally : null);
/** Tangga tertutup selama penjaganya masih hidup. */
export const stairsLocked = (g) => g.depth !== LAST_DEPTH && g.monsters.some((m) => MONSTERS[m.k].boss);

export function passable(g, x, y) {
  return inside(x, y) && g.tiles[at(x, y)] !== T.WALL && !solidAt(g, x, y);
}
const free = (g, x, y) => passable(g, x, y) && !monsterAt(g, x, y) && !(g.p.x === x && g.p.y === y) && !allyAt(g, x, y) && !propAt(g, x, y);

/** Statistik pemain setelah dihitung dengan perlengkapan. */
export function stats(g) {
  const { p } = g;
  const s = { atk: p.atk, def: p.def, crit: p.crit, dodge: p.dodge, power: p.power, leech: 0, gold: 1 };
  for (const eq of [p.weapon, p.armor, p.charm]) {
    if (!eq) continue;
    const d = ITEMS[eq.k];
    s.atk += (d.atk || 0) + (d.slot === 'weapon' ? eq.plus : 0);
    s.def += (d.def || 0) + (d.slot === 'armor' ? eq.plus : 0);
    for (const key of ['crit', 'dodge', 'power', 'leech', 'gold']) s[key] += d[key] || 0;
  }
  if (p.fury > 0) { s.atk = Math.round(s.atk * 1.6); s.leech += 0.2; }
  s.dodge = Math.min(s.dodge, 0.45);
  s.cdMax = Math.max(2, CLASSES[p.cls].ability.cd - p.haste);
  return s;
}

const sight = new WeakMap();
/** Petak yang terlihat pemain sekarang. Dihitung ulang, tidak ikut disimpan. */
export function visible(g) {
  const key = `${g.depth}:${g.p.x}:${g.p.y}`;
  const hit = sight.get(g);
  if (hit?.key === key) return hit.set;
  const set = fov(g.tiles, g.p.x, g.p.y, SIGHT);
  sight.set(g, { key, set });
  return set;
}
export const seenMonsters = (g) => { const v = visible(g); return g.monsters.filter((m) => v.has(at(m.x, m.y))); };

export function score(g) {
  return g.p.gold + (g.saved || 0) * 75 + g.kills * 10 + (g.depth - 1) * 100 + g.p.level * 25 + (g.over?.win || g.endless ? 1000 : 0);
}

const SPOTTED = {
  warga: 'Ada warga desa terikat di sini! Dekati untuk membebaskannya.',
  mbok: 'Lampu minyak menyala. Itu warung Mbok.',
  sesajen: 'Wangi dupa tercium dari sebuah altar.',
};

/** Setelah menang, lanjut turun ke Goa Tanpa Dasar dengan jagoan yang sama. */
export function delve(g) {
  if (!g.over?.win) return false;
  g.over = null;
  g.endless = true;
  g.events = [];
  enterFloor(g);
  say(g, 'Mustika menyala menuntunmu lebih dalam. Tidak ada dasarnya.', 'penting');
  return true;
}

function look(g) {
  const see = visible(g);
  for (const i of see) g.explored[i] = 1;
  for (const p of g.props) {
    if (p.seen || !SPOTTED[p.k] || !see.has(at(p.x, p.y))) continue;
    p.seen = true;
    say(g, SPOTTED[p.k], 'penting');
    g.events.push({ t: 'spot' });
  }
}

function say(g, text, kind = '') {
  g.log.push({ text, kind, turn: g.turn });
  if (g.log.length > 60) g.log.shift();
}

// ---------------------------------------------------------------- aksi pemain

/** Jalankan satu aksi. Mengembalikan true kalau aksi itu memakan giliran. */
export function act(g, a) {
  g.events = [];
  if (g.over) return false;
  if (g.perks) {
    if (a.type === 'perk' && g.perks.includes(a.k)) takePerk(g, a.k);
    return false;
  }
  const before = g.depth;
  const spent = ACTIONS[a.type]?.(g, a) ?? false;
  if (spent && !g.over && g.depth === before) endTurn(g);
  return spent;
}

const ACTIONS = {
  wait: () => true,

  move(g, { dx, dy }) {
    const { p } = g, x = p.x + dx, y = p.y + dy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
    const m = monsterAt(g, x, y);
    if (m) { strike(g, m); return true; }
    const solid = solidAt(g, x, y);
    if (solid?.k === 'warga') return rescue(g, solid);
    if (solid) { g.events.push({ t: solid.k === 'mbok' ? 'shop' : 'altar' }); return false; }
    if (!passable(g, x, y)) return false;
    if (allyAt(g, x, y)) { g.ally.x = p.x; g.ally.y = p.y; }
    p.x = x; p.y = y;
    g.events.push({ t: 'step' });
    arrive(g);
    return true;
  },

  descend(g) {
    if (g.tiles[at(g.p.x, g.p.y)] !== T.STAIRS) return false;
    if (stairsLocked(g)) { say(g, `${MONSTERS[g.monsters.find((m) => MONSTERS[m.k].boss).k].name} menutup tangga. Kalahkan dia dulu.`, 'penting'); return false; }
    enterFloor(g);
    return true;
  },

  use(g, { i }) {
    const item = g.p.bag[i];
    if (!item) return false;
    if (ITEMS[item.k].slot) { equip(g, i); return true; }
    if (!USE[item.k](g)) return false;
    if (--item.n <= 0) g.p.bag.splice(i, 1);
    g.events.push({ t: 'use', k: item.k });
    return true;
  },

  drop(g, { i }) {
    const [item] = g.p.bag.splice(i, 1);
    if (!item) return false;
    g.items.push({ ...item, x: g.p.x, y: g.p.y, left: true });
    say(g, `${itemName(item)} kamu tinggalkan.`);
    return true;
  },

  buy(g, { i }) {
    const ware = g.shop?.[i];
    const near = g.props.some((s) => s.k === 'mbok' && cheb(s, g.p) <= 1);
    if (!ware || !near) return false;
    if (g.p.gold < ware.price) { say(g, 'Kepengmu kurang.'); return false; }
    const { price, ...item } = ware;
    if (!give(g, item)) { say(g, 'Tasmu penuh.'); return false; }
    g.p.gold -= price;
    g.shop.splice(i, 1);
    say(g, `Kamu membeli ${itemName(item)}.`, 'baik');
    g.events.push({ t: 'coin' });
    return false;
  },

  offer(g, { k }) {
    const { p } = g, altar = g.props.find((s) => s.k === 'sesajen' && !s.used && cheb(s, p) <= 1);
    if (!altar || !offerable(g, k)) return false;
    altar.used = true;
    g.offered = (g.offered || 0) + 1;
    g.events.push({ t: 'altar-used' });
    if (k === 'darah') {
      p.maxhp -= BLOOD;
      p.hp = Math.min(p.hp, p.maxhp);
      say(g, 'Darahmu meresap ke batu altar.', 'buruk');
      rollPerks(g);
    } else if (k === 'kepeng') {
      p.gold -= offerPrice(g.depth);
      p.weapon.plus++;
      say(g, `${itemName(p.weapon)} berpendar.`, 'baik');
    } else {
      const gear = rollGear(g, 3);
      gear.plus += ITEMS[gear.k].slot === 'charm' ? 0 : 1;
      drop(g, gear, [p.x, p.y]);
      say(g, 'Pusaka muncul, dan sesuatu datang menagihnya!', 'penting');
      for (const i of [...g.items].filter((i) => same(i, p) && !i.left)) pickUp(g, i);
      for (let n = 0; n < 3; n++) { const s = freeNear(g, altar.x, altar.y) || beside(g); if (s) spawn(g, rollMonster(g), ...s).awake = true; }
    }
    return true;
  },

  ultimate(g) {
    const { p } = g, s = stats(g), ult = CLASSES[p.cls].ultimate, foes = seenMonsters(g);
    if (p.ki < KI_MAX) { say(g, `${ult.name} terisi ${p.ki}%. Kalahkan musuh untuk mengisinya.`); return false; }
    if (!foes.length) { say(g, 'Tidak ada musuh yang terlihat.'); return false; }
    p.ki = 0;
    say(g, `${ult.name}!`, 'penting');
    g.events.push({ t: 'ultimate', x: p.x, y: p.y });
    const shot = (k, m) => g.events.push({ t: 'shot', k, from: [p.x, p.y], to: [m.x, m.y] });
    if (ult.kind === 'fury') p.fury = 7; // giliran ini ikut terhitung
    if (ult.kind === 'rain') for (const m of foes) { shot('fire', m); hurt(g, m, Math.round((9 + p.level * 2.2 + int(g, 0, 3)) * s.power)); }
    if (ult.kind === 'volley') for (let n = 0; n < 6; n++) {
      const alive = foes.filter((m) => m.hp > 0 && g.monsters.includes(m));
      if (!alive.length) break;
      const m = alive[n % alive.length], crit = chance(g, s.crit);
      shot('arrow', m);
      hurt(g, m, Math.max(1, Math.round((s.atk + int(g, 0, 2)) * s.power * (crit ? 2 : 1) * 0.8) - foe(m).def), crit);
    }
    if (ult.kind === 'roar') {
      for (const m of foes) m.stun = Math.max(m.stun, MONSTERS[m.k].boss ? 1 : 3);
      if (g.ally) g.ally.fury = 8;
    }
    return true;
  },

  ability(g, { x, y }) {
    const { p } = g, s = stats(g), def = CLASSES[p.cls].ability;
    if (p.cd > 0) { say(g, `${def.name} siap ${p.cd} giliran lagi.`); return false; }
    if (def.kind === 'spin') {
      const near = g.monsters.filter((m) => cheb(m, p) === 1);
      if (!near.length) { say(g, 'Tidak ada musuh di sekelilingmu.'); return false; }
      g.events.push({ t: 'spin', x: p.x, y: p.y });
      for (const m of near) hurt(g, m, Math.max(2, Math.round((s.atk * 1.3 + int(g, 0, 2)) * s.power) - foe(m).def));
    } else if (def.kind === 'pet') {
      const s2 = petStats(p.level, s.power), spot = beside(g);
      const near = g.ally && cheb(g.ally, p) <= 1;
      if (!spot) return false;
      if (near && g.ally.hp >= s2.hp) { say(g, 'Macanmu sudah segar di sisimu.'); return false; }
      say(g, g.ally ? 'Macan kembali ke sisimu dengan tenaga penuh.' : 'Macan melompat keluar dari kegelapan!', 'baik');
      const [ax, ay] = near ? [g.ally.x, g.ally.y] : spot;
      g.ally = { id: g.ally?.id ?? g.nextId++, k: 'macan', x: ax, y: ay, hp: s2.hp, maxhp: s2.hp };
      g.events.push({ t: 'summon', x: ax, y: ay });
    } else {
      const targets = seenMonsters(g).sort((a, b) => cheb(a, p) - cheb(b, p) || a.hp - b.hp);
      const m = targets.find((t) => t.x === x && t.y === y) || targets[0];
      if (!m) { say(g, 'Tidak ada musuh yang terlihat.'); return false; }
      g.events.push({ t: 'shot', k: def.kind, from: [p.x, p.y], to: [m.x, m.y] });
      if (def.kind === 'fire') {
        const dmg = Math.round((7 + p.level * 1.8 + int(g, 0, 3)) * s.power);
        for (const o of g.monsters.filter((o) => o !== m && cheb(o, m) === 1)) hurt(g, o, Math.ceil(dmg / 2));
        hurt(g, m, dmg);
      } else {
        const crit = chance(g, s.crit);
        hurt(g, m, Math.max(1, Math.round((s.atk + 1 + int(g, 0, 2)) * s.power * (crit ? 2 : 1)) - foe(m).def), crit);
      }
    }
    p.cd = s.cdMax + 1;
    return true;
  },
};

const USE = {
  jamu(g) {
    const { p } = g;
    if (p.hp >= p.maxhp && !p.poison) { say(g, 'Nyawamu masih penuh.'); return false; }
    p.poison = 0;
    heal(g, Math.ceil(p.maxhp / 2));
    say(g, 'Jamu pahit itu menghangatkan badan.', 'baik');
    return true;
  },
  sakti(g) { g.p.maxhp += 6; g.p.poison = 0; heal(g, g.p.maxhp); say(g, 'Badanmu terasa jauh lebih kuat.', 'baik'); return true; },
  airsuci(g) {
    const foes = seenMonsters(g);
    if (!foes.length) { say(g, 'Tidak ada musuh yang terlihat.'); return false; }
    say(g, 'Air suci memercik terang.', 'baik');
    for (const m of foes) hurt(g, m, (8 + g.depth * 2) * (MONSTERS[m.k].ghost ? 2 : 1));
    return true;
  },
  kemenyan(g) {
    const foes = seenMonsters(g);
    if (!foes.length) { say(g, 'Tidak ada musuh yang terlihat.'); return false; }
    for (const m of foes) m.stun = MONSTERS[m.k].boss ? 2 : 5;
    say(g, 'Asap kemenyan membuat musuh pingsan.', 'baik');
    return true;
  },
  halimun(g) { g.p.hidden = 12; say(g, 'Tubuhmu memudar ditelan kabut.', 'baik'); return true; },
  loncat(g) {
    let best = null;
    for (let n = 0; n < 12; n++) {
      const s = freeSpot(g);
      if (s && g.tiles[at(...s)] !== T.TRAP && (!best || cheb({ x: s[0], y: s[1] }, g.p) > cheb({ x: best[0], y: best[1] }, g.p))) best = s;
    }
    if (!best) return false;
    [g.p.x, g.p.y] = best;
    say(g, 'Angin membawamu ke tempat lain.', 'baik');
    arrive(g);
    return true;
  },
  peta(g) {
    g.tiles.forEach((t, i) => {
      const x = i % W, y = (i / W) | 0;
      if (t !== T.WALL || DIRS.some(([dx, dy]) => x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && g.tiles[at(x + dx, y + dy)] !== T.WALL)) g.explored[i] = 1;
    });
    say(g, 'Seluruh lantai ini tergambar di benakmu.', 'baik');
    return true;
  },
  asah(g) { g.p.weapon.plus++; say(g, `Senjatamu kini ${itemName(g.p.weapon)}.`, 'baik'); return true; },
  benang(g) { g.p.armor.plus++; say(g, `Zirahmu kini ${itemName(g.p.armor)}.`, 'baik'); return true; },
};

function equip(g, i) {
  const { p } = g, item = p.bag[i], { slot } = ITEMS[item.k], old = p[slot];
  p[slot] = item;
  if (old) p.bag[i] = old; else p.bag.splice(i, 1);
  say(g, `${itemName(item)} kamu pakai.`, 'baik');
  g.events.push({ t: 'equip' });
}

function give(g, item) {
  const { bag } = g.p;
  const stack = isStack(item) && bag.find((b) => b.k === item.k);
  if (stack) { stack.n += item.n; return true; }
  const { slot } = ITEMS[item.k];
  if (slot && !g.p[slot]) { g.p[slot] = item; return true; }
  if (bag.length >= BAG_SIZE) return false;
  bag.push(item);
  return true;
}

function arrive(g) {
  const { p } = g;
  if (g.tiles[at(p.x, p.y)] === T.TRAP) {
    say(g, 'Bambu runcing menusuk kakimu!', 'buruk');
    wound(g, 3 + g.depth, 'ranjau bambu');
  }
  const chest = propAt(g, p.x, p.y);
  if (chest?.k === 'peti') {
    g.props.splice(g.props.indexOf(chest), 1);
    say(g, 'Kamu membuka peti tua.', 'baik');
    g.events.push({ t: 'chest' });
    drop(g, rollGear(g, 1), [p.x, p.y]);
    drop(g, { k: 'kepeng', n: 10 + g.depth * 5 }, [p.x, p.y]);
  }
  for (const item of g.items.filter((i) => same(i, p) && !i.left)) pickUp(g, item);
  look(g);
}

function pickUp(g, ground) {
  const { x, y, left, ...item } = ground;
  const take = () => g.items.splice(g.items.indexOf(ground), 1);
  if (item.k === 'mustika') {
    take();
    g.over = { win: true };
    say(g, 'Mustika kembali ke tanganmu. Desa selamat!', 'penting');
    g.events.push({ t: 'win' });
  } else if (item.k === 'kepeng') {
    take();
    const n = Math.round(item.n * stats(g).gold);
    g.p.gold += n;
    say(g, `Kamu menemukan ${n} kepeng.`);
    g.events.push({ t: 'coin' });
  } else if (give(g, item)) {
    take();
    say(g, `Kamu mengambil ${itemName(item)}.`, 'baik');
    g.events.push({ t: 'pickup' });
  } else {
    ground.left = true;
    say(g, `Tasmu penuh, ${itemName(item)} kamu biarkan.`);
  }
}

function rescue(g, who) {
  if (seenMonsters(g).some((m) => m.awake && !m.loot)) { say(g, 'Masih ada siluman di dekat sini. Usir dulu!', 'buruk'); return false; }
  g.props.splice(g.props.indexOf(who), 1);
  g.saved = (g.saved || 0) + 1;
  heal(g, Math.ceil(g.p.maxhp * 0.15));
  drop(g, chance(g, 0.4) ? rollGear(g, 1) : { k: 'jamu', n: 1 }, [who.x, who.y]);
  drop(g, { k: 'kepeng', n: 15 + g.depth * 4 }, [who.x, who.y]);
  say(g, 'Ikatannya lepas! Ia membalut lukamu dan meninggalkan bekalnya.', 'baik');
  g.events.push({ t: 'rescue', x: who.x, y: who.y });
  return true;
}

const BLOOD = 6;
export function offerable(g, k) {
  if (k === 'darah') return g.p.maxhp > BLOOD * 3;
  if (k === 'kepeng') return g.p.gold >= offerPrice(g.depth);
  return k in OFFERS;
}

function strike(g, m) {
  const s = stats(g), d = foe(m), trait = ITEMS[g.p.weapon.k].trait;
  const sneak = !m.awake || g.p.hidden > 0;
  const crit = sneak || chance(g, s.crit);
  const dmg = Math.max(1, (s.atk + int(g, -1, 1)) * (crit ? 2 : 1) - d.def);
  g.events.push({ t: 'lunge', id: 0, to: [m.x, m.y] });
  if (sneak) say(g, `${d.name} tidak menyadari seranganmu!`, 'baik');
  g.p.hidden = 0;
  const behind = trait === 'tembus' && monsterAt(g, 2 * m.x - g.p.x, 2 * m.y - g.p.y);
  hurt(g, m, dmg, crit);
  if (behind) hurt(g, behind, Math.max(1, Math.round(s.atk * 0.7) - foe(behind).def));
  if (m.hp > 0) {
    if (trait === 'ganda' && chance(g, 0.25)) hurt(g, m, Math.max(1, s.atk - d.def));
    if (trait === 'bisa') m.venom = 3;
    if (trait === 'pening' && !MONSTERS[m.k].boss && chance(g, 0.25)) { m.stun = 2; say(g, `${d.name} pingsan terhantam gada.`, 'baik'); }
  }
  if (s.leech) heal(g, Math.max(1, Math.round(dmg * s.leech)));
}

function hurt(g, m, dmg, crit = false) {
  if (m.hp <= 0) return;
  const d = MONSTERS[m.k], { name } = foe(m);
  m.hp -= dmg;
  m.awake = true;
  g.events.push({ t: 'hit', x: m.x, y: m.y, n: dmg, crit });
  if (m.hp > 0) { say(g, `${name} kena ${dmg}${crit ? ', kritis!' : '.'}`); return; }
  g.monsters.splice(g.monsters.indexOf(m), 1);
  g.kills++;
  if (m.elite) g.elites = (g.elites || 0) + 1;
  g.slain = { ...g.slain, [m.k]: (g.slain?.[m.k] || 0) + 1 };
  g.events.push({ t: 'die', x: m.x, y: m.y, k: m.k });
  say(g, `${name} tumbang.`, 'baik');
  if (m.loot) drop(g, { k: 'kepeng', n: m.loot }, landing(g, m));
  if (d.boss && g.depth !== LAST_DEPTH) {
    g.danger = [];
    drop(g, { ...rollGear(g, 2) }, landing(g, m));
    drop(g, { k: 'sakti', n: 1 }, landing(g, m));
    drop(g, { k: 'kepeng', n: 45 }, landing(g, m));
    say(g, `${d.name} lenyap jadi asap. Tangga terbuka!`, 'penting');
  } else if (d.boss) {
    g.danger = [];
    for (const o of g.monsters) g.events.push({ t: 'die', x: o.x, y: o.y, k: o.k });
    g.monsters = [];
    drop(g, { k: 'mustika' }, landing(g, m));
    say(g, 'Buto Ijo roboh. Mustika tergeletak di lantai!', 'penting');
  } else if (m.elite || chance(g, 0.13)) drop(g, rollItem(g), landing(g, m));
  g.p.ki = Math.min(KI_MAX, (g.p.ki || 0) + (d.boss ? 50 : m.elite ? 20 : 7));
  gainXp(g, d.xp * (m.elite ? 2 : 1));
}

// Kuntilanak bisa mati di dalam dinding, jadi jatuhannya digeser ke lantai terdekat.
function landing(g, m) {
  if (passable(g, m.x, m.y)) return [m.x, m.y];
  const near = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy]).find(([x, y]) => passable(g, x, y));
  return near || [g.p.x, g.p.y];
}

function heal(g, n) {
  const got = Math.min(n, g.p.maxhp - g.p.hp);
  g.p.hp += got;
  if (got > 0) g.events.push({ t: 'heal', x: g.p.x, y: g.p.y, n: got });
}

function wound(g, dmg, by) {
  if (g.over) return;
  g.p.hp -= dmg;
  g.events.push({ t: 'ouch', x: g.p.x, y: g.p.y, n: dmg });
  if (g.p.hp > 0) return;
  g.p.hp = 0;
  g.over = { win: false, by };
  say(g, `Kamu gugur karena ${by}.`, 'buruk');
  g.events.push({ t: 'dead' });
}

// ---------------------------------------------------------------- naik level

function gainXp(g, xp) {
  g.p.xp += xp;
  offerPerks(g);
}

function offerPerks(g) {
  if (g.perks || g.p.xp < xpFor(g.p.level)) return;
  g.p.xp -= xpFor(g.p.level);
  g.p.level++;
  g.p.maxhp += 2;
  heal(g, Math.ceil(g.p.maxhp * 0.25));
  say(g, `Kamu naik ke level ${g.p.level}!`, 'penting');
  g.events.push({ t: 'level' });
  rollPerks(g);
}

function rollPerks(g) {
  const pool = Object.keys(PERKS).filter((k) => !(k === 'cepat' && stats(g).cdMax <= 2) && !(k === 'pulih' && g.p.regen >= 3));
  g.perks = shuffle(g, pool).slice(0, 3);
}

function takePerk(g, k) {
  const { p } = g;
  ({
    nyawa() { p.maxhp += 8; heal(g, 8); },
    serang() { p.atk++; },
    tahan() { p.def++; },
    kritis() { p.crit += 0.07; },
    hindar() { p.dodge += 0.06; },
    jurus() { p.power += 0.3; },
    cepat() { p.haste++; },
    pulih() { p.regen++; },
  })[k]();
  g.perks = null;
  say(g, `Kamu mempelajari ${PERKS[k].name}.`, 'baik');
  offerPerks(g);
}

// ---------------------------------------------------------------- giliran musuh

function endTurn(g) {
  const { p } = g;
  g.turn++;
  if (g.ally) allyTurn(g);
  const see = visible(g);
  const walk = distances(p.x, p.y, (x, y) => passable(g, x, y));
  for (const m of [...g.monsters]) {
    if (g.over) return;
    if (m.hp <= 0) continue;
    if (m.venom > 0) { m.venom--; hurt(g, m, 2 + Math.floor(g.depth / 4)); if (m.hp <= 0) continue; }
    if (m.stun > 0) { m.stun--; continue; }
    const near = see.has(at(m.x, m.y));
    if (!m.awake) {
      if (near && !p.hidden && chance(g, cheb(m, p) <= 3 ? 0.55 : 0.22)) {
        m.awake = true;
        g.events.push({ t: 'alert', x: m.x, y: m.y });
        if (m.elite) say(g, `${foe(m).name} melihatmu!`, 'penting');
      }
      continue;
    }
    m.lost = near && !p.hidden ? 0 : m.lost + 1;
    if (m.lost > 14 && !MONSTERS[m.k].boss) { m.awake = false; m.lost = 0; continue; }
    m.energy += foe(m).speed;
    while (m.energy >= 100 && !g.over) { m.energy -= 100; think(g, m, walk, see); }
  }
  if (g.over) return;

  if (p.cd > 0) p.cd--;
  if (p.hidden > 0) p.hidden--;
  if (p.fury > 0) p.fury--;
  if (g.ally?.fury > 0) g.ally.fury--;
  if (p.poison > 0) { p.poison--; wound(g, 1, 'racun'); }
  // Istirahat hanya memulihkan sampai batas tertentu, jadi jamu tetap berharga.
  else if (g.turn % (12 - p.regen * 2) === 0 && p.hp < restCap(g)) p.hp++;
  if (g.turn % 90 === 0 && g.depth !== LAST_DEPTH && g.monsters.length < 20) wander(g, see);
}

export const restCap = (g) => Math.ceil(g.p.maxhp * (0.5 + g.p.regen * 0.15));

// Tamu tak diundang, supaya menunggu nyawa pulih ada risikonya.
function wander(g, see) {
  const s = freeSpot(g);
  if (s && !see.has(at(...s))) spawn(g, rollMonster(g), ...s).awake = true;
}

function think(g, m, walk, see) {
  const { p } = g, ai = MONSTERS[m.k].ai;
  // Musuh melawan macan kalau pemain di luar jangkauan, dan kadang memilihnya walau keduanya dekat.
  const tempted = g.ally && cheb(g.ally, m) === 1 && !m.windup && !m.loot && !m.rest && (p.hidden > 0 || cheb(m, p) > 1 || chance(g, 0.5));
  if (tempted && !(MONSTERS[m.k].boss && chance(g, 0.4))) return maul(g, m);
  if (p.hidden > 0) return roam(g, m);
  if (ai === 'blorong') return blorongTurn(g, m, walk);
  if (ai === 'bos') return bossTurn(g, m, walk);
  if (ai === 'maling' && m.loot) return flee(g, m, walk);
  if (ai === 'lompat') {
    if (m.rest) { m.rest = false; return; }
    if (cheb(m, p) > 1) { chase(g, m, walk); if (cheb(m, p) > 1) { chase(g, m, walk); m.rest = true; } return; }
  }
  if (cheb(m, p) === 1) return bite(g, m);
  if (ai === 'tembak' && see.has(at(m.x, m.y)) && cheb(m, p) <= 6 && chance(g, 0.6)) {
    g.events.push({ t: 'shot', k: 'ember', from: [m.x, m.y], to: [p.x, p.y] });
    return bite(g, m, 0.75);
  }
  if (ai === 'seruduk' && see.has(at(m.x, m.y))) {
    const dx = Math.sign(p.x - m.x), dy = Math.sign(p.y - m.y), n = cheb(m, p);
    if (n <= 5 && m.x + dx * n === p.x && m.y + dy * n === p.y && runUp(g, m, dx, dy, n - 1)) return bite(g, m, 1.2);
  }
  if (ai === 'tembus') {
    // Dinding tidak masalah, tapi Mbok dan siluman lain tetap harus diputari.
    const away = ([x, y]) => Math.hypot(x - p.x, y - p.y);
    const steps = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy])
      .filter(([x, y]) => inside(x, y) && !monsterAt(g, x, y) && !allyAt(g, x, y) && !solidAt(g, x, y) && !(x === m.px && y === m.py));
    steps.sort((a, b) => away(a) - away(b));
    [m.px, m.py] = [m.x, m.y];
    goTo(m, steps[0]);
    return;
  }
  chase(g, m, walk);
}

// ---------------------------------------------------------------- macan

function allyTurn(g) {
  const a = g.ally, { p } = g, see = visible(g);
  if (g.turn % 4 === 0 && a.hp < a.maxhp) a.hp++;
  const foes = g.monsters.filter((m) => m.awake && cheb(m, a) <= 7 && see.has(at(m.x, m.y)) && !(m.loot && cheb(m, a) > 2));
  const prey = foes.sort((m, n) => cheb(m, a) - cheb(n, a) || m.hp - n.hp)[0];
  if (prey && cheb(prey, a) === 1) {
    g.events.push({ t: 'lunge', id: a.id, to: [prey.x, prey.y] });
    const { atk } = petStats(p.level, stats(g).power);
    return hurt(g, prey, Math.max(1, (atk + int(g, -1, 1)) * (a.fury > 0 ? 2 : 1) - foe(prey).def));
  }
  const goal = prey || p;
  if (!prey && cheb(a, p) <= 1) return;
  const walk = distances(goal.x, goal.y, (x, y) => passable(g, x, y));
  const safe = options(g, a).filter(([x, y]) => walk[at(x, y)] >= 0 && !g.danger.some(([dx, dy]) => dx === x && dy === y));
  safe.sort((m, n) => walk[at(...m)] - walk[at(...n)]);
  if (safe[0] && walk[at(...safe[0])] <= walk[at(a.x, a.y)]) goTo(a, safe[0]);
}

function woundAlly(g, dmg) {
  const a = g.ally;
  a.hp -= dmg;
  g.events.push({ t: 'bitten', x: a.x, y: a.y, n: dmg });
  if (a.hp > 0) return;
  g.ally = null;
  g.events.push({ t: 'die', x: a.x, y: a.y, k: 'macan' });
  say(g, 'Macanmu roboh dan kembali ke alam gaib.', 'buruk');
}

function maul(g, m) {
  g.events.push({ t: 'lunge', id: m.id, to: [g.ally.x, g.ally.y] });
  woundAlly(g, Math.max(1, foe(m).atk + int(g, -1, 1)));
}

function runUp(g, m, dx, dy, n) {
  for (let i = 1; i <= n; i++) if (!free(g, m.x + dx * i, m.y + dy * i)) return false;
  m.x += dx * n; m.y += dy * n;
  return true;
}

function options(g, m) {
  return DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => free(g, x, y) && g.tiles[at(x, y)] !== T.TRAP);
}

function goTo(m, s) { if (s) [m.x, m.y] = s; }

function chase(g, m, walk) {
  const here = walk[at(m.x, m.y)];
  const steps = options(g, m).filter(([x, y]) => walk[at(x, y)] >= 0 && (here < 0 || walk[at(x, y)] <= here));
  steps.sort((a, b) => walk[at(...a)] - walk[at(...b)] || Math.hypot(a[0] - g.p.x, a[1] - g.p.y) - Math.hypot(b[0] - g.p.x, b[1] - g.p.y));
  if (!steps.some((s) => walk[at(...s)] < here)) {
    // Tuyul yang sedang kabur bisa menyumbat lorong; siluman lain menyelinap melewatinya.
    const plug = g.monsters.find((o) => o.loot && o !== m && cheb(o, m) === 1 && walk[at(o.x, o.y)] >= 0 && walk[at(o.x, o.y)] < here);
    if (plug) { [m.x, m.y, plug.x, plug.y] = [plug.x, plug.y, m.x, m.y]; return; }
  }
  goTo(m, steps[0]);
}

function flee(g, m, walk) {
  const steps = options(g, m).sort((a, b) => walk[at(...b)] - walk[at(...a)]);
  if (steps[0] && walk[at(...steps[0])] >= walk[at(m.x, m.y)]) goTo(m, steps[0]);
  else if (cheb(m, g.p) === 1) bite(g, m);
}

function roam(g, m) {
  const steps = options(g, m);
  if (steps.length && chance(g, 0.5)) goTo(m, pick(g, steps));
}

function bite(g, m, scale = 1) {
  const { p } = g, d = { ...MONSTERS[m.k], ...foe(m) }, s = stats(g);
  if (scale !== 0.75) g.events.push({ t: 'lunge', id: m.id, to: [p.x, p.y] });
  if (chance(g, s.dodge)) {
    say(g, `Kamu menghindari ${d.name}.`);
    g.events.push({ t: 'miss', x: p.x, y: p.y });
    return;
  }
  const dmg = Math.max(1, Math.round((d.atk + int(g, -1, 1)) * scale) - s.def);
  say(g, `${d.name} melukaimu ${dmg}.`, 'buruk');
  wound(g, dmg, d.name);
  if (g.over) return;
  if (d.ai === 'racun' && chance(g, 0.5)) { p.poison = Math.max(p.poison, 4); say(g, 'Kamu keracunan.', 'buruk'); }
  if (d.ai === 'hisap') m.hp = Math.min(m.maxhp, m.hp + Math.ceil(dmg / 2));
  if (d.ai === 'maling' && p.gold > 0) {
    m.loot = Math.min(p.gold, 8 + g.depth * 4);
    p.gold -= m.loot;
    say(g, `Tuyul mencuri ${m.loot} kepeng!`, 'buruk');
  }
  if (d.ai === 'pental' && chance(g, 0.35)) {
    const x = p.x + Math.sign(p.x - m.x), y = p.y + Math.sign(p.y - m.y);
    if (free(g, x, y)) { p.x = x; p.y = y; say(g, 'Kamu terpental!', 'buruk'); arrive(g); }
  }
}

function crushAlly(g, dmg) {
  if (g.ally && g.danger.some(([x, y]) => x === g.ally.x && y === g.ally.y)) woundAlly(g, dmg);
}

function blorongTurn(g, m, walk) {
  const { p } = g;
  if (m.windup) {
    m.windup = null;
    g.events.push({ t: 'slam', cells: g.danger, k: 'bisa' });
    crushAlly(g, 10);
    if (g.danger.some(([x, y]) => x === p.x && y === p.y)) {
      const dmg = Math.max(3, Math.round(13 * (m.pow || 1)) + int(g, -1, 1) - stats(g).def);
      say(g, `Semburan bisa melepuhkanmu, ${dmg}!`, 'buruk');
      p.poison = Math.max(p.poison, 4);
      wound(g, dmg, 'Nyi Blorong');
    }
    g.danger = [];
    return;
  }
  if (!m.phase && m.hp < m.maxhp / 2) {
    m.phase = 1;
    say(g, 'Nyi Blorong mendesis. Ular-ularnya datang!', 'penting');
    g.events.push({ t: 'roar' });
    for (const s of shuffle(g, options(g, m)).slice(0, 2)) spawn(g, 'ular', ...s).awake = true;
    return;
  }
  const n = cheb(m, p);
  if (n <= 5 && visible(g).has(at(m.x, m.y)) && chance(g, 0.35)) {
    // Garis lurus dari Blorong melewati pemain, berhenti di dinding.
    const cells = [];
    for (let i = 1; i <= 7; i++) {
      const x = Math.round(m.x + ((p.x - m.x) / n) * i), y = Math.round(m.y + ((p.y - m.y) / n) * i);
      if (!inside(x, y) || g.tiles[at(x, y)] === T.WALL) break;
      cells.push([x, y]);
    }
    m.windup = 'bisa';
    g.danger = cells;
    say(g, 'Nyi Blorong menarik napas. Menyingkir ke samping!', 'penting');
  } else if (n === 1) bite(g, m);
  else chase(g, m, walk);
}

function bossTurn(g, m, walk) {
  const { p } = g;
  if (m.windup) {
    const kind = m.windup;
    m.windup = null;
    g.events.push({ t: 'slam', cells: g.danger });
    crushAlly(g, kind === 'slam' ? 24 : 17);
    if (g.danger.some(([x, y]) => x === p.x && y === p.y)) {
      const dmg = Math.max(4, Math.round((kind === 'slam' ? 40 : 29) * (m.pow || 1)) + int(g, -2, 2) - stats(g).def);
      say(g, kind === 'slam' ? `Hantaman Buto Ijo meremukkanmu, ${dmg}!` : `Batu besar menimpamu, ${dmg}!`, 'buruk');
      wound(g, dmg, 'Buto Ijo');
    }
    g.danger = [];
    return;
  }
  const phase = m.hp < m.maxhp / 3 ? 2 : m.hp < (m.maxhp * 2) / 3 ? 1 : 0;
  if (phase > (m.phase || 0)) {
    m.phase = phase;
    say(g, 'Buto Ijo meraung memanggil bala bantuan!', 'penting');
    g.events.push({ t: 'roar' });
    for (const s of shuffle(g, options(g, m)).slice(0, 2)) spawn(g, phase === 1 ? 'tuyul' : 'pocong', ...s).awake = true;
    return;
  }
  const n = cheb(m, p);
  if (n <= 2 && chance(g, 0.3)) {
    m.windup = 'slam';
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if ((x || y) && passable(g, m.x + x, m.y + y)) g.danger.push([m.x + x, m.y + y]);
    say(g, 'Buto Ijo mengangkat gadanya. Menjauh!', 'penting');
  } else if (n > 2 && chance(g, 0.45)) {
    m.windup = 'batu';
    g.danger = [[p.x, p.y], ...DIRS.slice(0, 4).map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => passable(g, x, y))];
    say(g, 'Buto Ijo mencungkil batu besar. Menyingkir!', 'penting');
  } else if (n === 1) bite(g, m);
  else chase(g, m, walk);
}

// ---------------------------------------------------------------- jalan otomatis

function pathStep(g, tx, ty) {
  const known = (x, y) => g.explored[at(x, y)] && passable(g, x, y) && (g.tiles[at(x, y)] !== T.TRAP || (x === tx && y === ty) || (x === g.p.x && y === g.p.y));
  const dist = distances(tx, ty, (x, y) => known(x, y));
  const here = dist[at(g.p.x, g.p.y)];
  if (here <= 0) return null;
  return DIRS.find(([dx, dy]) => dist[at(g.p.x + dx, g.p.y + dy)] === here - 1) || null;
}

/** Langkah berikutnya menuju petak yang sudah dikenal, atau null. */
export function stepTo(g, x, y) {
  if (!inside(x, y) || !g.explored[at(x, y)]) return null;
  if (cheb(g.p, { x, y }) === 1 && solidAt(g, x, y)) return [x - g.p.x, y - g.p.y];
  if (!passable(g, x, y)) {
    const next = DIRS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => passable(g, a, b) && g.explored[at(a, b)]);
    if (!solidAt(g, x, y) || !next.length) return null;
    next.sort((a, b) => cheb(g.p, { x: a[0], y: a[1] }) - cheb(g.p, { x: b[0], y: b[1] }));
    return pathStep(g, ...next[0]);
  }
  return pathStep(g, x, y);
}

/** Tujuan jelajah otomatis terdekat: barang, peti, atau tepi wilayah yang belum dikenal. */
export function exploreTarget(g) {
  const { p } = g;
  const dist = distances(p.x, p.y, (x, y) => g.explored[at(x, y)] && passable(g, x, y) && g.tiles[at(x, y)] !== T.TRAP);
  let best = null, bestD = Infinity;
  const consider = (x, y, bias = 0) => {
    const d = dist[at(x, y)];
    if (d > 0 && d + bias < bestD) { bestD = d + bias; best = [x, y]; }
  };
  for (const i of [...g.items.filter((i) => !i.left), ...g.props.filter((q) => q.k === 'peti')]) if (g.explored[at(i.x, i.y)]) consider(i.x, i.y, -4);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (dist[at(x, y)] > 0 && dist[at(x, y)] < bestD && DIRS.some(([dx, dy]) => !g.explored[at(x + dx, y + dy)])) consider(x, y);
  }
  return best;
}

export function stairs(g) {
  const i = g.tiles.indexOf(T.STAIRS);
  return i >= 0 && g.explored[i] ? [i % W, (i / W) | 0] : null;
}

/** Periksa save game sebelum dipakai; kembalikan null kalau tidak cocok. */
export function restore(json) {
  try {
    const g = JSON.parse(json);
    if (g?.v !== VERSION || g.tiles?.length !== W * H || !CLASSES[g.p?.cls] || g.over) return null;
    g.events = [];
    // Save dari versi sebelum ada macan dan sesajen.
    g.ally ??= null; g.slain ??= {}; g.offered ??= 0; g.saved ??= 0; g.p.ki ??= 0; g.p.fury ??= 0;
    return g;
  } catch { return null; }
}
