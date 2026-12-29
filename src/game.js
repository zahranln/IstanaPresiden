// Aturan game. Tidak menyentuh DOM, dan seluruh state berupa JSON polos
// sehingga save game cukup JSON.stringify(g).
import { chance, hashSeed, int, pick, rand, shuffle, weighted } from './rng.js';
import { BAG_SIZE, BREATH, CLASSES, ELITES, ITEMS, JAB, LAST_DEPTH, MONSTERS, OFFERS, PERKS, deepScale, floorInfo, offerPrice, petStats, xpFor } from './data.js';
import { DIRS, H, T, W, at, distances, fov, generate, inside } from './map.js';

export const VERSION = 1;
const SIGHT = 8;
export const MIDBOSS_DEPTH = 4;
const ALTAR_DEPTHS = [2, 4, 6];
export const KI_MAX = 100;
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const same = (a, b) => a.x === b.x && a.y === b.y;

// ---------------------------------------------------------------- awal game

function makeHero(cls) {
  const c = CLASSES[cls];
  return {
    x: 0, y: 0, cls, hp: c.hp, maxhp: c.hp, atk: c.atk, def: c.def, crit: c.crit, dodge: c.dodge,
    power: 1, haste: 0, regen: 0, level: 1, xp: 0, gold: 0, cd: 0, poison: 0, hidden: 0, ki: 0, fury: 0,
    weapon: { k: c.weapon, plus: 0 }, armor: { k: c.armor, plus: 0 }, charm: null,
    bag: c.bag.map((i) => ({ ...i })), perks: null, ally: null, stamina: BREATH.max,
  };
}

/**
 * `crew` [{ cls, name }] membuat permainan co-op: semua jagoan ada di g.heroes,
 * dan g.p menunjuk jagoan yang sedang beraksi atau sedang diincar.
 * Tanpa `crew`, g.p adalah satu-satunya jagoan dan g.heroes tidak ada.
 */
export function newGame({ cls = 'pendekar', seed = String(Date.now()), daily = false, crew = null } = {}) {
  const g = {
    v: VERSION, seed, daily, rng: hashSeed(seed), depth: 0, turn: 0, kills: 0, nextId: 1,
    log: [], events: [], over: null, slain: {}, offered: 0, saved: 0,
    p: null,
  };
  if (crew) g.heroes = crew.map((c, i) => ({ ...makeHero(c.cls), id: 0 - i, name: c.name, down: false }));
  g.p = crew ? g.heroes[0] : makeHero(cls);
  tell(g, 'Mustika desa dicuri Buto Ijo. Rebut kembali dari lantai 8.', 'penting');
  enterFloor(g);
  return g;
}

function enterFloor(g) {
  g.depth++;
  const arena = g.depth === LAST_DEPTH, deep = g.depth > LAST_DEPTH;
  const map = generate(g, { arena, theme: floorInfo(g.depth).theme });
  Object.assign(g, { tiles: map.tiles, explored: new Array(W * H).fill(0), monsters: [], items: [], props: [], shop: null });
  const crew = team(g), extra = crew.length - 1;
  for (const h of crew) {
    h.x = h.y = -9;
    if (h.ally) h.ally.x = h.ally.y = -9;
    if (h.down) { h.down = false; h.hp = Math.ceil(h.maxhp * 0.3); }
  }
  for (const h of crew) [h.x, h.y] = h === crew[0] ? map.start : freeNear(g, ...map.start) || freeSpot(g, [map.rooms[0]]) || freeSpot(g);
  each(g, () => { if (g.p.ally) [g.p.ally.x, g.p.ally.y] = beside(g); });
  const spot = (roomFilter = () => true) => freeSpot(g, map.rooms.filter((r, i) => roomFilter(i)));

  if (arena) {
    const boss = spawn(g, 'buto', ...map.end);
    boss.awake = false;
  } else {
    const count = 4 + Math.floor(Math.min(g.depth, 11) * 1.1) + int(g, 0, 2) + extra;
    for (let n = 0; n < count; n++) {
      const s = spot((i) => i !== 0);
      if (!s) continue;
      const k = rollMonster(g);
      const m = spawn(g, k, ...s);
      if (g.depth > 1 && chance(g, 0.06 + Math.min(g.depth, 14) * 0.01)) promote(g, m);
      if (k === 'tikus') for (const [dx, dy] of DIRS) if (free(g, s[0] + dx, s[1] + dy) && chance(g, 0.2)) { spawn(g, k, s[0] + dx, s[1] + dy); break; }
    }
    const loot = 3 + int(g, 0, 1) + extra * 2;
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
  tell(g, `Lantai ${g.depth}: ${floorInfo(g.depth).name}.`, 'penting');
  g.events.push({ t: 'floor' });
  each(g, () => look(g));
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
  for (let n = 1; n < team(g).length; n++) g.shop.push({ k: 'jamu', n: 1, price: ITEMS.jamu.price + 5 });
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
  // Makin banyak jagoan, makin tebal nyawa musuhnya.
  const extra = team(g).length - 1;
  const crowd = 1 + extra * (MONSTERS[k].boss ? 0.5 : 0.2) + extra * (extra - 1) * 0.1;
  const hp = Math.round(MONSTERS[k].hp * deepScale(g.depth) * crowd);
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

/** Semua jagoan, termasuk yang pingsan. Permainan sendirian berisi satu orang. */
export const team = (g) => g.heroes || [g.p];
export const living = (g) => team(g).filter((h) => !h.down);
/** Jalankan `fn` sekali untuk tiap jagoan yang masih berdiri, dengan g.p menunjuk kepadanya. */
function each(g, fn) {
  const me = g.p;
  for (const h of living(g)) { g.p = h; fn(h); }
  g.p = me;
}
export const heroAt = (g, x, y) => team(g).find((h) => h.x === x && h.y === y) || null;
/** Barang yang sengaja ditinggalkan jagoan ini. Teman lain tetap boleh mengambilnya. */
export const skips = (g, i) => (Array.isArray(i.left) ? i.left.includes(g.p.id) : !!i.left);
const leftMark = (g, before) => (g.heroes ? [...(before || []), g.p.id] : true);

export const monsterAt = (g, x, y) => g.monsters.find((m) => m.x === x && m.y === y);
/** Petak merah: semua yang akan dihantam siluman yang sedang ancang-ancang. */
export const danger = (g) => g.monsters.flatMap((m) => m.aim || []);
export const propAt = (g, x, y) => g.props.find((p) => p.x === x && p.y === y);
export const isStack = (i) => !ITEMS[i.k]?.slot;
export const itemName = (i) => (i.k === 'kepeng' ? `${i.n} kepeng` : i.k === 'mustika' ? 'Mustika Desa' : ITEMS[i.k].name + (i.plus ? ` +${i.plus}` : ''));

/** Mbok, altar sesajen, dan warga tawanan tidak bisa dilewati. */
export const solidAt = (g, x, y) => { const p = propAt(g, x, y); return p && p.k !== 'peti' ? p : null; };
export const allyAt = (g, x, y) => team(g).find((h) => h.ally && h.ally.x === x && h.ally.y === y)?.ally || null;
/** Tangga tertutup selama penjaganya masih hidup. */
export const stairsLocked = (g) => g.depth !== LAST_DEPTH && g.monsters.some((m) => MONSTERS[m.k].boss);

export function passable(g, x, y) {
  return inside(x, y) && g.tiles[at(x, y)] !== T.WALL && !solidAt(g, x, y);
}
const free = (g, x, y) => passable(g, x, y) && !monsterAt(g, x, y) && !living(g).some((h) => h.x === x && h.y === y) && !allyAt(g, x, y) && !propAt(g, x, y);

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
/** Petak yang terlihat jagoan g.p sekarang. Dihitung ulang, tidak ikut disimpan. */
export function visible(g) {
  let cache = sight.get(g);
  if (!cache || cache.tiles !== g.tiles) sight.set(g, cache = { tiles: g.tiles, sets: new Map() });
  const key = at(g.p.x, g.p.y);
  if (!cache.sets.has(key)) {
    if (cache.sets.size > 12) cache.sets.clear();
    cache.sets.set(key, fov(g.tiles, g.p.x, g.p.y, SIGHT));
  }
  return cache.sets.get(key);
}
export const seenMonsters = (g) => { const v = visible(g); return g.monsters.filter((m) => v.has(at(m.x, m.y))); };

export function score(g) {
  const crew = team(g);
  return crew.reduce((sum, h) => sum + h.gold, 0) + (g.saved || 0) * 75 + g.kills * 10 + (g.depth - 1) * 100 + Math.max(...crew.map((h) => h.level)) * 25 + (g.over?.win || g.endless ? 1000 : 0);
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
  tell(g, 'Mustika menyala menuntunmu lebih dalam. Tidak ada dasarnya.', 'penting');
  return true;
}

function look(g) {
  const see = visible(g);
  for (const i of see) g.explored[i] = 1;
  for (const p of g.props) {
    if (p.seen || !SPOTTED[p.k] || !see.has(at(p.x, p.y))) continue;
    p.seen = true;
    tell(g, SPOTTED[p.k], 'penting');
    g.events.push({ t: 'spot' });
  }
}

/** Pesan untuk jagoan g.p. Di co-op, `who` membuat pesan "kamu" tidak salah alamat. */
function say(g, text, kind = '', who = g.p?.id) {
  g.log.push(g.heroes ? { text, kind, turn: g.turn, who } : { text, kind, turn: g.turn });
  if (g.log.length > (g.heroes ? 40 : 60)) g.log.shift();
}
/** Pesan untuk semua orang. */
const tell = (g, text, kind) => say(g, text, kind, null);

// ---------------------------------------------------------------- aksi pemain

/** Jalankan satu aksi. Mengembalikan true kalau aksi itu memakan giliran. */
export function act(g, a) {
  g.events = [];
  if (g.over) return false;
  if (g.p.perks) {
    if (a.type === 'perk' && g.p.perks.includes(a.k)) takePerk(g, a.k);
    return false;
  }
  const before = g.depth;
  const spent = ACTIONS[a.type]?.(g, a) ?? false;
  if (spent && !g.over && g.depth === before) endTurn(g);
  return spent;
}

/**
 * Satu aksi dari satu jagoan di permainan co-op. Musuh belum bergerak:
 * kapan ronde berakhir ditentukan server lewat worldTurn.
 */
export function heroAct(g, id, a) {
  g.events = [];
  const hero = g.heroes.find((h) => h.id === id);
  if (g.over || !hero || hero.down) return false;
  g.p = hero;
  let spent = false;
  if (hero.perks) {
    if (a.type === 'perk' && hero.perks.includes(a.k)) takePerk(g, a.k);
  } else if (Object.hasOwn(ACTIONS, a.type)) spent = ACTIONS[a.type](g, a) ?? false;
  for (const e of g.events) e.who ??= id;
  return spent;
}

/** Semua macan dan siluman bergerak sekali. */
export function worldTurn(g) {
  g.events = [];
  if (!g.over) endTurn(g);
}

/** Jagoan pingsan, misalnya karena pemainnya pergi terlalu lama. */
export function knockOut(g, id, by) {
  const hero = g.heroes.find((h) => h.id === id);
  g.events = [];
  if (g.over || !hero || hero.down) return;
  g.p = hero;
  faint(g, by);
}

/** Pesan ke seluruh regu. Tidak memakan giliran, dan yang pingsan pun boleh. */
export function chat(g, id, text) {
  const { name } = g.heroes.find((h) => h.id === id);
  g.events = [{ t: 'say', id, text }];
  g.chat = [...(g.chat || []), { id, text }].slice(-20);
  tell(g, `${name}: ${text}`, 'penting');
}

const ACTIONS = {
  wait: () => true,

  move(g, { dx, dy }) {
    const { p } = g, x = p.x + dx, y = p.y + dy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
    const m = monsterAt(g, x, y);
    if (m) { if (!spend(g, BREATH.attack)) return false; strike(g, m); return true; }
    const mate = heroAt(g, x, y);
    if (mate?.down) return revive(g, mate);
    const solid = solidAt(g, x, y);
    if (solid?.k === 'warga') return rescue(g, solid);
    if (solid) { g.events.push({ t: solid.k === 'mbok' ? 'shop' : 'altar' }); return false; }
    if (!passable(g, x, y)) return false;
    const swap = mate || allyAt(g, x, y);
    if (swap) { swap.x = p.x; swap.y = p.y; }
    p.x = x; p.y = y;
    g.events.push({ t: 'step' });
    arrive(g);
    return true;
  },

  /** Berguling sampai dua petak, boleh menembus sosok lain, dan kebal sampai giliran ini selesai. */
  roll(g, { dx, dy }) {
    const { p } = g;
    if (dx === undefined) [dx, dy] = rollAway(g);
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
    const to = rollTo(g, dx, dy);
    if (!to) { say(g, 'Tidak ada ruang untuk berguling ke sana.'); return false; }
    if (!spend(g, BREATH.roll)) return false;
    [p.x, p.y] = to;
    p.rolling = true;
    g.events.push({ t: 'roll', x: p.x, y: p.y });
    arrive(g);
    return true;
  },

  descend(g) {
    if (g.tiles[at(g.p.x, g.p.y)] !== T.STAIRS) return false;
    if (stairsLocked(g)) { say(g, `${MONSTERS[g.monsters.find((m) => MONSTERS[m.k].boss).k].name} menutup tangga. Kalahkan dia dulu.`, 'penting'); return false; }
    if (living(g).some((h) => cheb(h, g.p) > 3)) { tell(g, `${g.p.name} menunggu di tangga. Semua harus berkumpul di sana.`, 'penting'); return false; }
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
    g.items.push({ ...item, x: g.p.x, y: g.p.y, left: leftMark(g) });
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
      for (const i of [...g.items].filter((i) => same(i, p) && !skips(g, i))) pickUp(g, i);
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
      if (g.p.ally) g.p.ally.fury = 8;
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
      const near = g.p.ally && cheb(g.p.ally, p) <= 1;
      if (!spot) return false;
      if (near && g.p.ally.hp >= s2.hp) { say(g, 'Macanmu sudah segar di sisimu.'); return false; }
      say(g, g.p.ally ? 'Macan kembali ke sisimu dengan tenaga penuh.' : 'Macan melompat keluar dari kegelapan!', 'baik');
      const [ax, ay] = near ? [g.p.ally.x, g.p.ally.y] : spot;
      g.p.ally = { id: g.p.ally?.id ?? g.nextId++, k: 'macan', x: ax, y: ay, hp: s2.hp, maxhp: s2.hp };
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

function spend(g, n) {
  const { p } = g;
  if (p.stamina < n) {
    const text = 'Napasmu habis. Mundur atau tunggu sebentar.';
    if (g.log.at(-1)?.text !== text) say(g, text, 'buruk');
    return false;
  }
  p.stamina -= n;
  p.winded = true;
  return true;
}

function rollTo(g, dx, dy) {
  let to = null;
  for (let n = 1; n <= 2; n++) {
    const x = g.p.x + dx * n, y = g.p.y + dy * n;
    if (!passable(g, x, y)) break;
    if (!monsterAt(g, x, y) && !heroAt(g, x, y) && !allyAt(g, x, y)) to = [x, y];
  }
  return to;
}

/** Arah berguling kalau pemain tidak memilih: keluar dari petak merah, sejauh mungkin dari musuh. */
function rollAway(g) {
  const red = danger(g), foes = seenMonsters(g).filter((m) => m.awake);
  const worth = (dir) => {
    const to = rollTo(g, ...dir);
    if (!to) return -Infinity;
    const [x, y] = to;
    return Math.min(9, ...foes.map((m) => cheb(m, { x, y }))) - (red.some((c) => c[0] === x && c[1] === y) ? 50 : 0) - (g.tiles[at(x, y)] === T.TRAP ? 20 : 0);
  };
  return DIRS.reduce((a, b) => (worth(b) > worth(a) ? b : a));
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
  for (const item of g.items.filter((i) => same(i, p) && !skips(g, i))) pickUp(g, item);
  look(g);
}

function pickUp(g, ground) {
  const { x, y, left, ...item } = ground;
  const take = () => g.items.splice(g.items.indexOf(ground), 1);
  if (item.k === 'mustika') {
    take();
    g.over = { win: true };
    tell(g, g.heroes ? 'Mustika kembali ke tangan kalian. Desa selamat!' : 'Mustika kembali ke tanganmu. Desa selamat!', 'penting');
    g.events.push({ t: 'win' });
  } else if (item.k === 'kepeng') {
    take();
    // Di co-op kepeng dibagi: tiap orang dapat sedikit lebih banyak dari sekadar bagi rata.
    const crew = team(g).length;
    const n = Math.ceil((item.n * stats(g).gold * (1 + (crew - 1) * 0.3)) / crew - 1e-9);
    if (crew > 1) for (const h of team(g)) h.gold += n; else g.p.gold += n;
    say(g, `Kamu menemukan ${n} kepeng.`);
    g.events.push({ t: 'coin' });
  } else if (give(g, item)) {
    take();
    say(g, `Kamu mengambil ${itemName(item)}.`, 'baik');
    g.events.push({ t: 'pickup' });
  } else {
    ground.left = leftMark(g, left);
    say(g, `Tasmu penuh, ${itemName(item)} kamu biarkan.`);
  }
}

function revive(g, mate) {
  // Macan bisa sedang berdiri di atas yang pingsan.
  const pet = allyAt(g, mate.x, mate.y);
  if (pet) [pet.x, pet.y] = freeNear(g, mate.x, mate.y) || freeSpot(g);
  mate.down = false;
  mate.hp = Math.ceil(mate.maxhp * 0.3);
  mate.poison = 0;
  tell(g, `${g.p.name} membangunkan ${mate.name}!`, 'baik');
  g.events.push({ t: 'rescue', x: mate.x, y: mate.y });
  return true;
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
  g.events.push({ t: 'lunge', id: g.p.id || 0, to: [m.x, m.y] });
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
    drop(g, { ...rollGear(g, 2) }, landing(g, m));
    drop(g, { k: 'sakti', n: 1 }, landing(g, m));
    drop(g, { k: 'kepeng', n: 45 }, landing(g, m));
    tell(g, `${d.name} lenyap jadi asap. Tangga terbuka!`, 'penting');
  } else if (d.boss) {
    for (const o of g.monsters) g.events.push({ t: 'die', x: o.x, y: o.y, k: o.k });
    g.monsters = [];
    drop(g, { k: 'mustika' }, landing(g, m));
    tell(g, 'Buto Ijo roboh. Mustika tergeletak di lantai!', 'penting');
  } else if (m.elite || chance(g, 0.13)) drop(g, rollItem(g), landing(g, m));
  const killer = g.p, ki = d.boss ? 50 : m.elite ? 20 : 7;
  each(g, (h) => {
    h.ki = Math.min(KI_MAX, (h.ki || 0) + (h === killer ? ki : Math.ceil(ki / 2)));
    gainXp(g, d.xp * (m.elite ? 2 : 1));
  });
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
  if (g.over || g.p.down) return;
  g.p.hp -= dmg;
  g.events.push({ t: 'ouch', x: g.p.x, y: g.p.y, n: dmg });
  if (g.p.hp > 0) return;
  g.p.hp = 0;
  if (g.heroes) return faint(g, by);
  g.over = { win: false, by };
  say(g, `Kamu gugur karena ${by}.`, 'buruk');
  g.events.push({ t: 'dead' });
}

function faint(g, by) {
  Object.assign(g.p, { hp: 0, down: true, poison: 0, hidden: 0, fury: 0 });
  g.events.push({ t: 'dead', x: g.p.x, y: g.p.y });
  if (living(g).length) return tell(g, `${g.p.name} pingsan karena ${by}! Dekati untuk membangunkannya.`, 'buruk');
  g.over = { win: false, by };
  tell(g, `Kalian semua gugur. Pukulan terakhir dari ${by}.`, 'buruk');
}

// ---------------------------------------------------------------- naik level

function gainXp(g, xp) {
  g.p.xp += xp;
  offerPerks(g);
}

function offerPerks(g) {
  if (g.p.perks || g.p.xp < xpFor(g.p.level)) return;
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
  g.p.perks = shuffle(g, pool).slice(0, 3);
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
  g.p.perks = null;
  say(g, `Kamu mempelajari ${PERKS[k].name}.`, 'baik');
  offerPerks(g);
}

// ---------------------------------------------------------------- giliran musuh

function endTurn(g) {
  const me = g.p;
  slash(g); // pemain sudah beraksi: yang belum menyingkir kena
  if (g.over) return;
  g.turn++;
  each(g, (h) => { if (h.ally) allyTurn(g); });
  const views = new Map();
  each(g, (h) => views.set(h, { see: visible(g), walk: distances(h.x, h.y, (x, y) => passable(g, x, y)) }));
  for (const m of [...g.monsters]) {
    if (g.over) break;
    if (m.hp <= 0) continue;
    g.p = quarry(g, m, views);
    monsterTurn(g, m, views.get(g.p));
  }
  if (!g.over) {
    each(g, () => upkeep(g));
    if (g.turn % 90 === 0 && g.depth !== LAST_DEPTH && g.monsters.length < 20) wander(g, views);
  }
  g.p = me;
}

/** Jagoan yang diincar siluman ini: yang terlihat dan terdekat, dan bukan yang sedang gaib. */
function quarry(g, m, views) {
  const crew = living(g);
  if (crew.length === 1) return crew[0];
  const i = at(m.x, m.y);
  const cost = (h) => {
    const { see, walk } = views.get(h);
    return (walk[i] >= 0 ? walk[i] : cheb(h, m) + 10) + (see.has(i) ? 0 : 15) + (h.hidden > 0 ? 60 : 0);
  };
  return crew.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

function monsterTurn(g, m, { see, walk }) {
  const { p } = g;
  if (m.venom > 0) { m.venom--; hurt(g, m, 2 + Math.floor(g.depth / 4)); if (m.hp <= 0) return; }
  if (m.stun > 0) { m.stun--; m.windup = m.aim = null; return; }
  const near = see.has(at(m.x, m.y));
  if (!m.awake) {
    if (near && !p.hidden && chance(g, cheb(m, p) <= 3 ? 0.55 : 0.22)) {
      m.awake = true;
      g.events.push({ t: 'alert', x: m.x, y: m.y });
      if (m.elite) say(g, `${foe(m).name} melihatmu!`, 'penting');
    }
    return;
  }
  m.lost = near && !p.hidden ? 0 : m.lost + 1;
  if (m.lost > 14 && !MONSTERS[m.k].boss) { m.awake = false; m.lost = 0; return; }
  m.energy += foe(m).speed;
  while (m.energy >= 100 && !g.over && !p.down) {
    m.energy -= 100;
    think(g, m, walk, see);
    // Siluman cepat pun tidak boleh mengayun dan menghantam dalam giliran yang sama.
    if (m.windup) break;
  }
}

function upkeep(g) {
  const { p } = g;
  if (p.cd > 0) p.cd--;
  if (!p.winded) p.stamina = Math.min(BREATH.max, p.stamina + BREATH.regen);
  p.winded = p.rolling = false;
  if (p.hidden > 0) p.hidden--;
  if (p.fury > 0) p.fury--;
  if (p.ally?.fury > 0) p.ally.fury--;
  if (p.poison > 0) { p.poison--; wound(g, 1, 'racun'); }
  // Istirahat hanya memulihkan sampai batas tertentu, jadi jamu tetap berharga.
  else if (g.turn % (12 - p.regen * 2) === 0 && p.hp < restCap(g)) p.hp++;
}

export const restCap = (g) => Math.ceil(g.p.maxhp * (0.5 + g.p.regen * 0.15));

// Tamu tak diundang, supaya menunggu nyawa pulih ada risikonya.
function wander(g, views) {
  const s = freeSpot(g);
  if (s && ![...views.values()].some((v) => v.see.has(at(...s)))) spawn(g, rollMonster(g), ...s).awake = true;
}

function think(g, m, walk, see) {
  const { p } = g, ai = MONSTERS[m.k].ai;
  if (m.windup in SWINGS) return release(g, m);
  if (m.rest) { m.rest = false; return; }
  // Musuh melawan macan kalau pemain di luar jangkauan, dan kadang memilihnya walau keduanya dekat.
  const owner = living(g).find((h) => h.ally && cheb(h.ally, m) === 1);
  const tempted = owner && !m.windup && !m.loot && (p.hidden > 0 || cheb(m, p) > 1 || chance(g, 0.5));
  if (tempted && !(MONSTERS[m.k].boss && chance(g, 0.4))) return maul(g, m, owner);
  if (p.hidden > 0 && !m.windup) return roam(g, m);
  if (ai === 'blorong') return blorongTurn(g, m, walk);
  if (ai === 'bos') return bossTurn(g, m, walk);
  if (ai === 'maling' && m.loot) return flee(g, m, walk);
  if (ai === 'lompat' && cheb(m, p) > 1) { chase(g, m, walk); if (cheb(m, p) > 1) { chase(g, m, walk); m.rest = true; } return; }
  if (cheb(m, p) === 1) return swing(g, m);
  if (ai === 'tembak' && see.has(at(m.x, m.y)) && cheb(m, p) <= 6 && chance(g, 0.6)) return swing(g, m, 'ember', [[p.x, p.y]]);
  if (ai === 'seruduk' && see.has(at(m.x, m.y))) {
    const dx = Math.sign(p.x - m.x), dy = Math.sign(p.y - m.y), n = cheb(m, p);
    if (n <= 5 && m.x + dx * n === p.x && m.y + dy * n === p.y && lane(g, m, dx, dy, n - 1)) {
      return swing(g, m, 'seruduk', Array.from({ length: n + 1 }, (_, i) => [m.x + dx * (i + 1), m.y + dy * (i + 1)]));
    }
  }
  if (ai === 'tembus') {
    // Dinding tidak masalah, tapi Mbok dan siluman lain tetap harus diputari.
    const away = ([x, y]) => Math.hypot(x - p.x, y - p.y);
    const steps = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy])
      .filter(([x, y]) => inside(x, y) && !monsterAt(g, x, y) && !allyAt(g, x, y) && !living(g).some((h) => h.x === x && h.y === y) && !solidAt(g, x, y) && !(x === m.px && y === m.py));
    steps.sort((a, b) => away(a) - away(b));
    [m.px, m.py] = [m.x, m.y];
    goTo(m, steps[0]);
    return;
  }
  chase(g, m, walk);
}

// ---------------------------------------------------------------- macan

function allyTurn(g) {
  const a = g.p.ally, { p } = g, see = visible(g);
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
  const red = danger(g);
  const safe = options(g, a).filter(([x, y]) => walk[at(x, y)] >= 0 && !red.some(([dx, dy]) => dx === x && dy === y));
  safe.sort((m, n) => walk[at(...m)] - walk[at(...n)]);
  if (safe[0] && walk[at(...safe[0])] <= walk[at(a.x, a.y)]) goTo(a, safe[0]);
}

function woundAlly(g, owner, dmg) {
  const a = owner.ally;
  a.hp -= dmg;
  g.events.push({ t: 'bitten', x: a.x, y: a.y, n: dmg });
  if (a.hp > 0) return;
  owner.ally = null;
  g.events.push({ t: 'die', x: a.x, y: a.y, k: 'macan' });
  say(g, 'Macanmu roboh dan kembali ke alam gaib.', 'buruk', owner.id);
}

function maul(g, m, owner) {
  g.events.push({ t: 'lunge', id: m.id, to: [owner.ally.x, owner.ally.y] });
  woundAlly(g, owner, Math.max(1, foe(m).atk + int(g, -1, 1)));
}

/** Lurus ke depan sejauh n petak, tidak ada yang menghalangi. */
function lane(g, m, dx, dy, n) {
  for (let i = 1; i <= n; i++) if (!free(g, m.x + dx * i, m.y + dy * i)) return false;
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
  else if (cheb(m, g.p) === 1) swing(g, m);
}

function roam(g, m) {
  const steps = options(g, m);
  if (steps.length && chance(g, 0.5)) goTo(m, pick(g, steps));
}

// Ancang-ancang siluman biasa, dan pengali lukanya.
const SWINGS = { hit: 1, ember: 0.75, seruduk: 1.2 };

/** Ancang-ancang: petaknya merah sekarang, hantamannya jatuh saat siluman ini bergerak lagi. */
function swing(g, m, kind = 'hit', cells = null) {
  const { p } = g, { sweep } = MONSTERS[m.k];
  // Sebagian serangan jarak dekat adalah sabetan cepat: lebih ringan, tapi aba-abanya hanya sekejap (lihat landJabs).
  // Yang sedang memilih ilmu tidak bisa bereaksi, jadi tidak disabet.
  if (kind === 'hit' && !p.perks && chance(g, JAB.chance)) {
    m.windup = 'sabet';
    m.aim = [[p.x, p.y]];
    g.events.push({ t: 'jab' });
    return;
  }
  const near = (x, y) => (sweep === 'putar' ? 0 : Math.abs(x - p.x) + Math.abs(y - p.y));
  m.windup = kind;
  m.aim = (cells || [[p.x, p.y], ...(sweep ? DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => (x !== p.x || y !== p.y) && near(x, y) <= 1) : [])])
    .filter(([x, y]) => inside(x, y) && g.tiles[at(x, y)] !== T.WALL);
  g.events.push({ t: 'windup' });
}

function release(g, m) {
  const kind = m.windup, cells = m.aim || [], [first] = cells;
  m.windup = m.aim = null;
  // Ayunan besar meninggalkan celah satu giliran untuk dibalas.
  m.rest = kind === 'seruduk' || !!MONSTERS[m.k].sweep;
  if (first) g.events.push(kind === 'ember' ? { t: 'shot', k: kind, from: [m.x, m.y], to: first } : { t: 'lunge', id: m.id, to: first });
  crush(g, cells, foe(m).atk, () => bite(g, m, SWINGS[kind]));
  if (kind === 'seruduk') for (const [x, y] of cells) { if (!free(g, x, y)) break; m.x = x; m.y = y; }
}

export const jabs = (g) => g.monsters.filter((m) => m.windup === 'sabet');

function slash(g) {
  for (const m of jabs(g)) {
    if (g.over) return;
    const cells = m.aim;
    m.windup = m.aim = null;
    if (m.stun > 0) continue;
    g.events.push({ t: 'lunge', id: m.id, to: cells[0] });
    crush(g, cells, Math.round(foe(m).atk * JAB.scale), () => bite(g, m, JAB.scale));
  }
}

/** Waktu menghindar habis: jatuhkan semua sabetan tanpa memakan giliran. Dipanggil JAB.ms setelah aba-abanya. */
export function landJabs(g) {
  g.events = [];
  slash(g);
}

function bite(g, m, scale) {
  const { p } = g, d = { ...MONSTERS[m.k], ...foe(m) }, s = stats(g);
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

/** Hantam semua yang berdiri di petak merah: macan kena `petDmg`, jagoan lewat `fn` kecuali sedang berguling. */
function crush(g, cells, petDmg, fn) {
  const inside = (who) => cells.some(([x, y]) => x === who.x && y === who.y);
  for (const h of team(g)) if (h.ally && inside(h.ally)) woundAlly(g, h, petDmg);
  each(g, (h) => {
    if (!inside(h)) return;
    if (h.rolling) g.events.push({ t: 'miss', x: h.x, y: h.y });
    else fn(h);
  });
}

function blorongTurn(g, m, walk) {
  const { p } = g;
  if (m.windup) {
    const cells = m.aim || [];
    m.windup = m.aim = null;
    g.events.push({ t: 'slam', cells, k: 'bisa' });
    crush(g, cells, 10, (h) => {
      const dmg = Math.max(3, Math.round(27 * (m.pow || 1)) + int(g, -1, 1) - stats(g).def);
      say(g, `Semburan bisa melepuhkanmu, ${dmg}!`, 'buruk');
      h.poison = Math.max(h.poison, 4);
      wound(g, dmg, 'Nyi Blorong');
    });
    return;
  }
  if (!m.phase && m.hp < m.maxhp / 2) {
    m.phase = 1;
    tell(g, 'Nyi Blorong mendesis. Ular-ularnya datang!', 'penting');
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
    m.aim = cells;
    tell(g, 'Nyi Blorong menarik napas. Menyingkir ke samping!', 'penting');
  } else if (n === 1) swing(g, m);
  else chase(g, m, walk);
}

function bossTurn(g, m, walk) {
  const { p } = g;
  if (m.windup) {
    const kind = m.windup, cells = m.aim || [];
    m.windup = m.aim = null;
    g.events.push({ t: 'slam', cells });
    crush(g, cells, kind === 'slam' ? 24 : 17, () => {
      const dmg = Math.max(4, Math.round((kind === 'slam' ? 66 : 48) * (m.pow || 1)) + int(g, -2, 2) - stats(g).def);
      say(g, kind === 'slam' ? `Hantaman Buto Ijo meremukkanmu, ${dmg}!` : `Batu besar menimpamu, ${dmg}!`, 'buruk');
      wound(g, dmg, 'Buto Ijo');
    });
    return;
  }
  const phase = m.hp < m.maxhp / 3 ? 2 : m.hp < (m.maxhp * 2) / 3 ? 1 : 0;
  if (phase > (m.phase || 0)) {
    m.phase = phase;
    tell(g, 'Buto Ijo meraung memanggil bala bantuan!', 'penting');
    g.events.push({ t: 'roar' });
    for (const s of shuffle(g, options(g, m)).slice(0, 2)) spawn(g, phase === 1 ? 'tuyul' : 'pocong', ...s).awake = true;
    return;
  }
  const n = cheb(m, p);
  if (n <= 2 && chance(g, 0.3)) {
    m.windup = 'slam';
    m.aim = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => passable(g, x, y));
    tell(g, 'Buto Ijo mengangkat gadanya. Menjauh!', 'penting');
  } else if (n > 2 && chance(g, 0.45)) {
    m.windup = 'batu';
    m.aim = [[p.x, p.y], ...DIRS.slice(0, 4).map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => passable(g, x, y))];
    tell(g, 'Buto Ijo mencungkil batu besar. Menyingkir!', 'penting');
  } else if (n === 1) swing(g, m);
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
  for (const i of [...g.items.filter((i) => !skips(g, i)), ...g.props.filter((q) => q.k === 'peti')]) if (g.explored[at(i.x, i.y)]) consider(i.x, i.y, -4);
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
    if (g?.v !== VERSION || g.tiles?.length !== W * H || !CLASSES[g.p?.cls] || g.over || g.heroes) return null;
    g.events = [];
    // Save dari versi sebelum ada macan dan sesajen.
    g.p.ally ??= g.ally ?? null; g.p.perks ??= g.perks ?? null;
    delete g.ally; delete g.perks;
    g.slain ??= {}; g.offered ??= 0; g.saved ??= 0; g.p.ki ??= 0; g.p.fury ??= 0; g.p.stamina ??= BREATH.max;
    return g;
  } catch { return null; }
}
