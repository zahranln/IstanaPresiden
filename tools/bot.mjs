// Bot sederhana untuk menguji aturan dan menakar tingkat kesulitan.
import { act, danger, delve, landJabs, heroAct, worldTurn, exploreTarget, offerable, solidAt, stairsLocked, newGame, restCap, seenMonsters, stairs, stats, stepTo, visible } from '../src/game.js';
import { BREATH, ITEMS, MONSTERS } from '../src/data.js';
import { hashSeed } from '../src/rng.js';
import { DIRS, T, at } from '../src/map.js';
import { heroAt, passable, monsterAt } from '../src/game.js';

// Bot hanya sempat bereaksi terhadap separuh sabetan, kira-kira seperti manusia.
const tooSlow = (g) => hashSeed(`${g.seed}:${g.turn}`) % 2 === 0;
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const worth = (i) => (ITEMS[i.k].atk || 0) + (ITEMS[i.k].def || 0) * 1.5 + (i.plus || 0);

export function decide(g) {
  const { p } = g;
  if (g.p.perks) return { type: 'perk', k: ['serang', 'tahan', 'nyawa', 'jurus', 'hindar', 'kritis', 'cepat', 'pulih'].find((k) => g.p.perks.includes(k)) };
  const has = (k) => p.bag.findIndex((b) => b.k === k);
  // Tuyul yang sudah kabur membawa kepeng tidak dikejar, cukup dipukul kalau dekat.
  const foes = seenMonsters(g).filter((m) => m.awake && (!m.loot || cheb(m, p) === 1));
  const near = foes.filter((m) => cheb(m, p) === 1);

  const red = danger(g);
  if (red.some(([x, y]) => x === p.x && y === p.y)) {
    const out = DIRS.find(([dx, dy]) => passable(g, p.x + dx, p.y + dy) && !monsterAt(g, p.x + dx, p.y + dy) && !heroAt(g, p.x + dx, p.y + dy) && !red.some(([x, y]) => x === p.x + dx && y === p.y + dy));
    if (out) return { type: 'move', dx: out[0], dy: out[1] };
    if (p.stamina >= BREATH.roll) return { type: 'roll' };
  }
  if (p.hp < p.maxhp * 0.4 && foes.length) {
    for (const k of ['jamu', 'sakti', 'kemenyan', 'airsuci', 'loncat', 'halimun']) if (has(k) >= 0) return { type: 'use', i: has(k) };
  }
  for (const k of ['asah', 'benang', 'peta', 'sakti']) if (has(k) >= 0 && !foes.length) return { type: 'use', i: has(k) };
  if (!foes.length) {
    const up = p.bag.findIndex((b) => ITEMS[b.k].slot && (!p[ITEMS[b.k].slot] || worth(b) > worth(p[ITEMS[b.k].slot])));
    if (up >= 0) return { type: 'use', i: up };
    const junk = p.bag.findIndex((b) => ITEMS[b.k].slot);
    // Di co-op barang buangan akan dipungut temannya lalu dibuang lagi, jadi simpan saja.
    if (junk >= 0 && !g.heroes) return { type: 'drop', i: junk };
  }
  if (!foes.length && p.hp < p.maxhp * 0.5 && has('jamu') >= 0 && p.bag[has('jamu')].n > 2) return { type: 'use', i: has('jamu') };
  if (p.ki >= 100 && foes.length && (foes.length > 1 || MONSTERS[foes[0].k].boss || p.hp < p.maxhp * 0.6) && (p.cls !== 'pendekar' || near.length)) return { type: 'ultimate' };
  const petReady = p.cls === 'pawang' && p.cd === 0 && (!g.p.ally || (foes.length && g.p.ally.hp < g.p.ally.maxhp * 0.5));
  if (petReady) return { type: 'ability' };
  if (foes.length) {
    if (p.cd === 0 && p.cls !== 'pawang' && (p.cls !== 'pendekar' || near.length)) return { type: 'ability' };
    const t = (near.length ? near : foes).sort((a, b) => a.hp - b.hp)[0];
    if (near.length) return p.stamina < BREATH.attack ? { type: 'wait' } : { type: 'move', dx: t.x - p.x, dy: t.y - p.y };
    if (cheb(t, p) <= 3 && MONSTERS[t.k].ai !== 'tembak') return { type: 'wait' };
    const s = stepTo(g, t.x, t.y);
    return s ? { type: 'move', dx: s[0], dy: s[1] } : { type: 'wait' };
  }
  if (p.hp < restCap(g)) return { type: 'wait' };
  const shop = g.props.find((s) => s.k === 'mbok' && g.explored[at(s.x, s.y)]);
  if (shop && g.shop.some((w) => w.price <= p.gold)) {
    if (cheb(shop, p) === 1) return { type: 'buy', i: g.shop.findIndex((w) => w.price <= p.gold) };
    const s = stepTo(g, shop.x, shop.y);
    if (s) return { type: 'move', dx: s[0], dy: s[1] };
  }
  const captive = !foes.length && g.props.find((s) => s.k === 'warga' && g.explored[at(s.x, s.y)]);
  if (captive && !seenMonsters(g).some((m) => m.awake && !m.loot)) {
    const s = stepTo(g, captive.x, captive.y);
    if (s) return { type: 'move', dx: s[0], dy: s[1] };
  }
  const altar = g.props.find((s) => s.k === 'sesajen' && !s.used && g.explored[at(s.x, s.y)]);
  const gift = ['kepeng', 'darah'].find((k) => offerable(g, k));
  if (altar && gift) {
    if (cheb(altar, p) === 1) return { type: 'offer', k: gift };
    const s = stepTo(g, altar.x, altar.y);
    if (s && !solidAt(g, p.x + s[0], p.y + s[1])) return { type: 'move', dx: s[0], dy: s[1] };
  }
  const go = exploreTarget(g) || (!stairsLocked(g) && stairs(g));
  if (go) {
    const s = stepTo(g, ...go);
    if (s) return { type: 'move', dx: s[0], dy: s[1] };
  }
  if (g.tiles[at(p.x, p.y)] === T.STAIRS && !stairsLocked(g)) return { type: 'descend' };
  // Penjaga tangga bisa tertahan di lorong, jadi didatangi walau tidak terlihat.
  const sleeper = g.monsters.find((m) => visible(g).has(at(m.x, m.y))) || (stairsLocked(g) && g.monsters.find((m) => MONSTERS[m.k].boss));
  const s = sleeper && stepTo(g, sleeper.x, sleeper.y);
  return s ? { type: 'move', dx: s[0], dy: s[1] } : { type: 'wait' };
}

export function play(opts, { maxSteps = 12000, check, endless = false, setup } = {}) {
  const g = newGame(opts);
  setup?.(g);
  let steps = 0, shopFull = 0;
  while (!g.over && steps++ < maxSteps) {
    if (!g.p.perks && tooSlow(g)) landJabs(g);
    if (g.over) break;
    let a = decide(g);
    if (a.type === 'buy') { const n = g.shop.length; act(g, a); if (g.shop.length === n && ++shopFull > 3) g.shop = []; } else act(g, a);
    check?.(g, a);
    if (endless && g.over?.win) delve(g);
  }
  return { g, steps, stats: stats(g), foes: g.monsters.map((m) => MONSTERS[m.k].name) };
}

const patience = new WeakMap();

/** Aksi satu jagoan di co-op: menolong teman dulu, lalu bermain seperti biasa. */
export function decideCoop(g, hero) {
  const a = plan(g, hero);
  // Beri teman di depan kesempatan jalan dulu; kalau tidak, dua bot searah bertukar tempat selamanya.
  if (a.type !== 'move' || !g.heroes.some((h) => h !== hero && !h.down && h.x === hero.x + a.dx && h.y === hero.y + a.dy)) return a;
  const n = patience.get(hero) || 0, limit = 2 - hero.id;
  patience.set(hero, n >= limit ? 0 : n + 1);
  return n < limit ? { type: 'wait' } : a;
}

function plan(g, hero) {
  g.p = hero;
  const near = seenMonsters(g).some((m) => m.awake && !m.loot && cheb(m, hero) <= 2);
  const fallen = g.heroes.filter((h) => h.down).sort((a, b) => cheb(a, hero) - cheb(b, hero))[0];
  if (fallen && !near && !hero.perks) {
    if (cheb(fallen, hero) === 1) return { type: 'move', dx: fallen.x - hero.x, dy: fallen.y - hero.y };
    const s = stepTo(g, fallen.x, fallen.y);
    if (s) return { type: 'move', dx: s[0], dy: s[1] };
  }
  const a = decide(g);
  // Selama pemimpin menjelajah, yang lain mengikutinya. Begitu ia menunggu di tangga, mereka bebas belanja sendiri.
  const lead = g.heroes.find((h) => !h.down);
  if (lead !== hero && a.type === 'move' && g.tiles[at(lead.x, lead.y)] !== T.STAIRS && !seenMonsters(g).some((m) => m.awake && !m.loot)) {
    const s = cheb(lead, hero) > 2 && stepTo(g, lead.x, lead.y);
    if (!s || g.heroes.some((h) => h.x === hero.x + s[0] && h.y === hero.y + s[1])) return { type: 'wait' };
    return { type: 'move', dx: s[0], dy: s[1] };
  }
  // Yang sudah selesai menunggu di tangga, bukan mondar-mandir.
  if (a.type === 'descend' && g.heroes.some((h) => !h.down && cheb(h, hero) > 3)) return { type: 'wait' };
  return a;
}

export function playCoop(crew, seed, { maxTurns = 7000, check } = {}) {
  const g = newGame({ seed, crew: crew.map((cls, i) => ({ cls, name: `Bot ${i + 1}` })) });
  while (!g.over && g.turn < maxTurns) {
    const { depth } = g;
    for (const h of g.heroes) {
      if (h.down || g.over || g.depth !== depth) continue;
      for (let n = 0; h.perks && n < 9; n++) heroAct(g, h.id, decideCoop(g, h));
      const a = decideCoop(g, h);
      const before = g.shop?.length;
      heroAct(g, h.id, a);
      if (a.type === 'buy' && g.shop?.length === before) g.shop = [];
      check?.(g, a);
    }
    if (!g.over && g.depth === depth) { worldTurn(g); if (tooSlow(g)) landJabs(g); check?.(g, null); }
  }
  return g;
}
