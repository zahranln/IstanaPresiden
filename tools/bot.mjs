// Bot sederhana untuk menguji aturan dan menakar tingkat kesulitan.
import { act, delve, exploreTarget, offerable, solidAt, stairsLocked, newGame, restCap, seenMonsters, stairs, stats, stepTo, visible } from '../src/game.js';
import { ITEMS, MONSTERS } from '../src/data.js';
import { DIRS, T, at } from '../src/map.js';
import { passable, monsterAt } from '../src/game.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const worth = (i) => (ITEMS[i.k].atk || 0) + (ITEMS[i.k].def || 0) * 1.5 + (i.plus || 0);

export function decide(g) {
  const { p } = g;
  if (g.perks) return { type: 'perk', k: ['serang', 'tahan', 'nyawa', 'jurus', 'hindar', 'kritis', 'cepat', 'pulih'].find((k) => g.perks.includes(k)) };
  const has = (k) => p.bag.findIndex((b) => b.k === k);
  // Tuyul yang sudah kabur membawa kepeng tidak dikejar, cukup dipukul kalau dekat.
  const foes = seenMonsters(g).filter((m) => m.awake && (!m.loot || cheb(m, p) === 1));
  const near = foes.filter((m) => cheb(m, p) === 1);

  if (g.danger.some(([x, y]) => x === p.x && y === p.y)) {
    const out = DIRS.find(([dx, dy]) => passable(g, p.x + dx, p.y + dy) && !monsterAt(g, p.x + dx, p.y + dy) && !g.danger.some(([x, y]) => x === p.x + dx && y === p.y + dy));
    if (out) return { type: 'move', dx: out[0], dy: out[1] };
  }
  if (p.hp < p.maxhp * 0.4 && foes.length) {
    for (const k of ['jamu', 'sakti', 'kemenyan', 'airsuci', 'loncat', 'halimun']) if (has(k) >= 0) return { type: 'use', i: has(k) };
  }
  for (const k of ['asah', 'benang', 'peta', 'sakti']) if (has(k) >= 0 && !foes.length) return { type: 'use', i: has(k) };
  if (!foes.length) {
    const up = p.bag.findIndex((b) => ITEMS[b.k].slot && (!p[ITEMS[b.k].slot] || worth(b) > worth(p[ITEMS[b.k].slot])));
    if (up >= 0) return { type: 'use', i: up };
    const junk = p.bag.findIndex((b) => ITEMS[b.k].slot);
    if (junk >= 0) return { type: 'drop', i: junk };
  }
  if (!foes.length && p.hp < p.maxhp * 0.5 && has('jamu') >= 0 && p.bag[has('jamu')].n > 2) return { type: 'use', i: has('jamu') };
  if (p.ki >= 100 && foes.length && (foes.length > 1 || MONSTERS[foes[0].k].boss || p.hp < p.maxhp * 0.6) && (p.cls !== 'pendekar' || near.length)) return { type: 'ultimate' };
  const petReady = p.cls === 'pawang' && p.cd === 0 && (!g.ally || (foes.length && g.ally.hp < g.ally.maxhp * 0.5));
  if (petReady) return { type: 'ability' };
  if (foes.length) {
    if (p.cd === 0 && p.cls !== 'pawang' && (p.cls !== 'pendekar' || near.length)) return { type: 'ability' };
    const t = (near.length ? near : foes).sort((a, b) => a.hp - b.hp)[0];
    if (near.length) return { type: 'move', dx: t.x - p.x, dy: t.y - p.y };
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
  const go = exploreTarget(g) || stairs(g);
  if (go) {
    const s = stepTo(g, ...go);
    if (s) return { type: 'move', dx: s[0], dy: s[1] };
  }
  if (g.tiles[at(p.x, p.y)] === T.STAIRS && !stairsLocked(g)) return { type: 'descend' };
  const sleeper = g.monsters.find((m) => visible(g).has(at(m.x, m.y)));
  const s = sleeper && stepTo(g, sleeper.x, sleeper.y);
  return s ? { type: 'move', dx: s[0], dy: s[1] } : { type: 'wait' };
}

export function play(opts, { maxSteps = 12000, check, endless = false, setup } = {}) {
  const g = newGame(opts);
  setup?.(g);
  let steps = 0, shopFull = 0;
  while (!g.over && steps++ < maxSteps) {
    let a = decide(g);
    if (a.type === 'buy') { const n = g.shop.length; act(g, a); if (g.shop.length === n && ++shopFull > 3) g.shop = []; } else act(g, a);
    check?.(g, a);
    if (endless && g.over?.win) delve(g);
  }
  return { g, steps, stats: stats(g), foes: g.monsters.map((m) => MONSTERS[m.k].name) };
}
