import test from 'node:test';
import assert from 'node:assert/strict';
import { heroAct, knockOut, living, newGame, restore, score, worldTurn } from '../src/game.js';
import { H, T, W, at } from '../src/map.js';
import { playCoop } from '../tools/bot.mjs';

/** Ruang kosong 11x11 berisi regu yang berjejer di tengah. */
function hall(...classes) {
  const g = newGame({ seed: 'regu', crew: classes.map((cls, i) => ({ cls, name: `P${i}` })) });
  g.tiles = new Array(W * H).fill(T.WALL);
  for (let y = 5; y < 16; y++) for (let x = 5; x < 16; x++) g.tiles[at(x, y)] = T.FLOOR;
  Object.assign(g, { monsters: [], items: [], props: [], log: [] });
  g.heroes.forEach((h, i) => { h.x = 9 + i; h.y = 10; if (h.ally) h.ally = null; });
  return g;
}
const foe = (g, k, x, y, extra = {}) => {
  const m = { id: g.nextId++, k, x, y, hp: 500, maxhp: 500, awake: true, energy: 0, lost: 0, stun: 0, pow: 1, ...extra };
  g.monsters.push(m);
  return m;
};

test('regu mulai di petak berbeda dan monster lebih tebal nyawanya', () => {
  const g = newGame({ seed: 'awal', crew: ['pendekar', 'dukun', 'pemburu', 'pawang'].map((cls) => ({ cls, name: cls })) });
  assert.equal(new Set(g.heroes.map((h) => `${h.x},${h.y}`)).size, 4);
  assert.deepEqual(g.heroes.map((h) => h.id), [0, -1, -2, -3]);
  const solo = newGame({ seed: 'awal' });
  const hp = (s, k) => s.monsters.find((m) => m.k === k && !m.elite)?.maxhp;
  const k = ['tikus', 'tuyul', 'ular', 'celeng'].find((q) => hp(g, q) && hp(solo, q));
  if (k) assert.ok(hp(g, k) > hp(solo, k));
});

test('aksi satu jagoan tidak menggerakkan musuh sampai worldTurn', () => {
  const g = hall('pendekar', 'dukun'), m = foe(g, 'pocong', 14, 10);
  assert.equal(heroAct(g, 0, { type: 'wait' }), true);
  assert.deepEqual([m.x, g.turn], [14, g.turn]);
  const turn = g.turn;
  worldTurn(g); worldTurn(g);
  assert.equal(g.turn, turn + 2);
  assert.ok(m.x < 14);
});

test('musuh mengincar jagoan terdekat, dan mengabaikan yang gaib', () => {
  const g = hall('pendekar', 'pendekar'), [a, b] = g.heroes;
  Object.assign(a, { x: 6, dodge: 0 }); Object.assign(b, { x: 13, dodge: 0 });
  foe(g, 'pocong', 14, 10);
  const hp = [a.hp, b.hp];
  for (let i = 0; i < 6; i++) worldTurn(g);
  assert.equal(a.hp, hp[0]);
  assert.ok(b.hp < hp[1]);
  b.hidden = 99;
  for (let i = 0; i < 12; i++) worldTurn(g);
  assert.ok(a.hp < hp[0], 'berpindah ke yang terlihat');
});

test('pingsan, dibangunkan teman, dan kalah hanya kalau semua tumbang', () => {
  const g = hall('pendekar', 'dukun'), [a, b] = g.heroes;
  knockOut(g, 0, 'Pocong');
  assert.ok(a.down && !g.over);
  assert.equal(heroAct(g, 0, { type: 'wait' }), false);
  assert.equal(heroAct(g, -1, { type: 'move', dx: -1, dy: 0 }), true);
  assert.ok(!a.down && a.hp > 0 && b.x === 10, 'penolong tetap di tempat');
  knockOut(g, 0, 'Pocong');
  knockOut(g, -1, 'Pocong');
  assert.deepEqual(g.over, { win: false, by: 'Pocong' });
});

test('teman yang berdiri bertukar tempat, tidak menghalangi lorong', () => {
  const g = hall('pendekar', 'dukun'), [a, b] = g.heroes;
  heroAct(g, 0, { type: 'move', dx: 1, dy: 0 });
  assert.deepEqual([a.x, b.x], [10, 9]);
});

test('tangga menunggu semua yang masih berdiri; yang pingsan bangun di lantai baru', () => {
  const g = hall('pendekar', 'dukun', 'pemburu'), [a, b, c] = g.heroes;
  g.tiles[at(a.x, a.y)] = T.STAIRS;
  b.x = 15;
  assert.equal(heroAct(g, 0, { type: 'descend' }), false);
  assert.equal(g.depth, 1);
  b.x = 10;
  c.x = 15;
  knockOut(g, -2, 'racun');
  heroAct(g, 0, { type: 'descend' });
  assert.equal(g.depth, 2);
  assert.ok(!c.down && c.hp > 0);
  assert.equal(living(g).length, 3);
});

test('pengalaman untuk semua, kepeng dibagi, barang buangan boleh diambil teman', () => {
  const g = hall('pendekar', 'dukun'), [a, b] = g.heroes;
  foe(g, 'pocong', 8, 10, { hp: 1 });
  a.crit = 1;
  heroAct(g, 0, { type: 'move', dx: -1, dy: 0 });
  assert.equal(g.kills, 1);
  assert.ok(b.xp > 0 || b.level > 1);
  a.perks = b.perks = null;
  g.items = [{ k: 'kepeng', n: 20, x: a.x, y: a.y + 1 }];
  const gold = [a.gold, b.gold];
  heroAct(g, 0, { type: 'move', dx: 0, dy: 1 });
  assert.equal(a.gold - gold[0], b.gold - gold[1]);
  assert.ok(a.gold > gold[0]);
  a.bag = [{ k: 'jamu', n: 1 }]; b.bag = [];
  heroAct(g, 0, { type: 'drop', i: 0 });
  heroAct(g, 0, { type: 'move', dx: 1, dy: 0 });
  heroAct(g, 0, { type: 'move', dx: -1, dy: 0 });
  assert.equal(a.bag.length, 0, 'yang membuang tidak memungut lagi');
  heroAct(g, 0, { type: 'move', dx: -1, dy: 0 });
  Object.assign(b, { x: 9, y: 12 });
  heroAct(g, -1, { type: 'move', dx: 0, dy: -1 });
  assert.equal(b.bag[0]?.k, 'jamu');
});

test('serangan area bos mengenai semua yang berdiri di petak merah', () => {
  const g = hall('pendekar', 'dukun'), hp = g.heroes.map((h) => h.hp = h.maxhp = 200);
  foe(g, 'buto', 10, 13, { windup: 'slam', aim: [[9, 10], [10, 10]] });
  worldTurn(g);
  assert.ok(g.heroes.every((h, i) => h.hp < hp[i]));
});

test('save co-op tidak dibuka sebagai permainan sendirian', () => {
  assert.equal(restore(JSON.stringify(hall('pendekar', 'dukun'))), null);
});

for (const crew of [['pendekar', 'dukun'], ['pawang', 'pawang', 'pemburu', 'dukun']]) {
  test(`regu bot ${crew.join('+')} bermain tanpa merusak keadaan`, () => {
    for (let i = 0; i < 3; i++) {
      const g = playCoop(crew, `uji-${i}`, { maxTurns: 1500, check(s) {
        assert.doesNotMatch(JSON.stringify(s), /null,"y"|NaN/);
        const up = living(s), spots = [...up, ...s.monsters, ...s.heroes.map((h) => h.ally).filter(Boolean)].map((o) => at(o.x, o.y));
        assert.equal(new Set(spots).size, spots.length, `dua sosok di satu petak, lantai ${s.depth} giliran ${s.turn}`);
        for (const h of up) assert.ok(h.hp > 0 && h.hp <= h.maxhp);
      } });
      assert.ok(Number.isFinite(score(g)));
    }
  });
}

test('macan minggir saat teman di bawahnya dibangunkan', () => {
  const g = hall('pawang', 'dukun'), [a, b] = g.heroes;
  Object.assign(b, { down: true, hp: 0 });
  a.ally = { id: 99, k: 'macan', x: b.x, y: b.y, hp: 9, maxhp: 9 };
  heroAct(g, 0, { type: 'move', dx: b.x - a.x, dy: 0 });
  assert.equal(b.down, false);
  assert.notDeepEqual([a.ally.x, a.ally.y], [b.x, b.y]);
});
