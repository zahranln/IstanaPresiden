import test from 'node:test';
import assert from 'node:assert/strict';
import { act, danger, delve, foe as foeStats, landJabs, newGame, promote, restCap, restore, stats, stepTo } from '../src/game.js';
import { nextTip } from '../src/tips.js';
import { newlyEarned, readTotals } from '../src/achievements.js';
import { BAG_SIZE, CLASSES, MONSTERS, xpFor } from '../src/data.js';
import { DIRS, H, T, W, at } from '../src/map.js';
import { decide } from '../tools/bot.mjs';

/** Ruang kosong dengan pemain di tengah, supaya tiap aturan diuji sendirian. */
function room(cls = 'pendekar') {
  const g = newGame({ cls, seed: 'uji' });
  g.tiles = g.tiles.map((_, i) => { const x = i % W, y = (i / W) | 0; return x > 9 && x < 31 && y > 4 && y < 26 ? T.FLOOR : T.WALL; });
  Object.assign(g, { monsters: [], items: [], props: [], depth: 2 });
  Object.assign(g.p, { x: 20, y: 15, dodge: 0, crit: 0 });
  return g;
}
const foe = (g, k, x, y, more = {}) => { const m = { id: g.nextId++, k, x, y, hp: 20, maxhp: 20, energy: 0, awake: true, stun: 0, lost: 0, ...more }; g.monsters.push(m); return m; };

test('menabrak musuh berarti menyerang, bukan berpindah', () => {
  const g = room(), m = foe(g, 'tikus', 21, 15);
  assert.equal(act(g, { type: 'move', dx: 1, dy: 0 }), true);
  assert.ok(m.hp < 20);
  assert.equal(g.p.x, 20);
});

test('musuh tidur selalu kena serangan kritis', () => {
  const awake = room(), asleep = room();
  foe(awake, 'tikus', 21, 15); foe(asleep, 'tikus', 21, 15, { awake: false });
  act(awake, { type: 'move', dx: 1, dy: 0 }); act(asleep, { type: 'move', dx: 1, dy: 0 });
  const hit = (g) => g.events.find((e) => e.t === 'hit');
  assert.equal(hit(awake).crit, false);
  assert.equal(hit(asleep).crit, true);
  assert.ok(hit(asleep).n > hit(awake).n);
});

test('menabrak dinding tidak memakan giliran', () => {
  const g = room(); g.p.x = 10;
  assert.equal(act(g, { type: 'move', dx: -1, dy: 0 }), false);
  assert.equal(g.turn, 0);
});

test('tuyul mencuri kepeng dan menjatuhkannya saat mati', () => {
  const g = room(); g.p.gold = 50;
  const m = foe(g, 'tuyul', 21, 15, { hp: 1 });
  for (let i = 0; i < 9 && !m.loot; i++) act(g, { type: 'wait' });
  assert.ok(m.loot > 0);
  assert.equal(g.p.gold + m.loot, 50);
  m.x = 21; m.y = 15;
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.equal(g.items.find((i) => i.k === 'kepeng').n, m.loot);
});

test('kuntilanak menembus dinding', () => {
  const g = room();
  for (let y = 5; y < 26; y++) g.tiles[at(22, y)] = T.WALL;
  const m = foe(g, 'kunti', 25, 15);
  for (let i = 0; i < 8; i++) act(g, { type: 'wait' });
  assert.ok(m.x <= 21 || g.p.hp < g.p.maxhp);
});

test('kuntilanak memutari Mbok yang menghalangi', () => {
  const g = room(), m = foe(g, 'kunti', 25, 15);
  g.props.push({ k: 'mbok', x: 23, y: 15 });
  for (let i = 0; i < 12; i++) act(g, { type: 'wait' });
  assert.ok(Math.abs(m.x - 20) <= 1 && Math.abs(m.y - 15) <= 1);
});

test('jurus punya jeda dan mengenai semua musuh di sekeliling', () => {
  const g = room(), foes = DIRS.map(([dx, dy]) => foe(g, 'tikus', 20 + dx, 15 + dy, { stun: 9 }));
  assert.equal(act(g, { type: 'ability' }), true);
  assert.ok(foes.every((m) => m.hp < 20));
  assert.equal(g.p.cd, stats(g).cdMax);
  assert.equal(act(g, { type: 'ability' }), false);
});

test('hantaman Buto Ijo bisa dihindari dengan keluar dari petak merah', () => {
  const setup = () => { const g = room(); g.depth = 8; foe(g, 'buto', 21, 15, { hp: 260, maxhp: 260, windup: 'slam', aim: [[20, 15]] }); return g; };
  const stay = setup(), run = setup();
  act(stay, { type: 'wait' }); act(run, { type: 'move', dx: -1, dy: 0 });
  assert.ok(stay.p.hp < stay.p.maxhp - 20);
  assert.equal(run.p.hp, run.p.maxhp);
});

test('membunuh Buto Ijo lalu mengambil mustika memenangkan game', () => {
  const g = room(); g.depth = 8;
  foe(g, 'buto', 21, 15, { hp: 1 });
  act(g, { type: 'move', dx: 1, dy: 0 });
  while (g.p.perks) act(g, { type: 'perk', k: g.p.perks[0] });
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.equal(g.over?.win, true);
});

test('naik level menahan permainan sampai ilmu dipilih', () => {
  const g = room(); g.p.xp = xpFor(1) - 1;
  foe(g, 'tikus', 21, 15, { hp: 1 });
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.equal(g.p.perks.length, 3);
  assert.equal(act(g, { type: 'wait' }), false);
  act(g, { type: 'perk', k: g.p.perks[0] });
  assert.equal(act(g, { type: 'wait' }), true);
});

test('jalan otomatis menghindari ranjau, tapi bisa keluar dari ranjau', () => {
  const g = room(); g.explored.fill(1);
  g.tiles[at(21, 15)] = T.TRAP;
  assert.notDeepEqual(stepTo(g, 23, 15), [1, 0]);
  g.p.x = 21;
  assert.ok(stepTo(g, 23, 15));
});

test('istirahat berhenti di batasnya', () => {
  const g = room(); g.p.hp = 5; g.depth = 8;
  for (let i = 0; i < 600; i++) act(g, { type: 'wait' });
  assert.equal(g.p.hp, restCap(g));
});

test('tas penuh tidak menghilangkan barang', () => {
  const g = room();
  g.p.bag = Array.from({ length: BAG_SIZE }, () => ({ k: 'golok', plus: 0 }));
  g.items.push({ k: 'keris', plus: 1, x: 21, y: 15 });
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.equal(g.p.bag.length, BAG_SIZE);
  assert.equal(g.items.length, 1);
});

test('warung menolak kalau kepeng kurang atau pembeli terlalu jauh', () => {
  const g = room();
  g.props.push({ k: 'mbok', x: 21, y: 15 }); g.shop = [{ k: 'jamu', n: 1, price: 25 }];
  act(g, { type: 'buy', i: 0 }); assert.equal(g.shop.length, 1);
  g.p.gold = 30; g.p.x = 12;
  act(g, { type: 'buy', i: 0 }); assert.equal(g.shop.length, 1);
  g.p.x = 20;
  act(g, { type: 'buy', i: 0 });
  assert.equal(g.shop.length, 0); assert.equal(g.p.gold, 5);
});

test('save game melanjutkan permainan yang persis sama', () => {
  const a = newGame({ cls: 'dukun', seed: 'simpan' });
  for (let i = 0; i < 150 && !a.over; i++) act(a, decide(a));
  const b = restore(JSON.stringify(a));
  a.events = [];
  assert.deepEqual(b, a);
  for (let i = 0; i < 150 && !a.over; i++) { act(a, decide(a)); act(b, decide(b)); }
  assert.deepEqual(b, a);
});

test('save game rusak atau dari versi lain ditolak', () => {
  for (const bad of [null, '', '{', '{}', 'null', JSON.stringify({ ...newGame({ seed: 'x' }), v: 0 })]) assert.equal(restore(bad), null);
});

const pet = (x, y, more = {}) => ({ id: 900, k: 'macan', x, y, hp: 20, maxhp: 20, ...more });

test('Pawang memanggil macan yang menyerang musuh dan bisa bertukar tempat', () => {
  const g = room('pawang');
  assert.equal(act(g, { type: 'ability' }), true);
  assert.equal(g.p.ally.k, 'macan');
  g.p.ally = pet(21, 15);
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.deepEqual([g.p.x, g.p.ally.x], [21, 20]);
  const m = foe(g, 'tikus', 19, 15, { stun: 5 });
  act(g, { type: 'wait' });
  assert.ok(m.hp < 20);
});

test('macan yang mati hilang, dan musuh yang jauh dari pemain menyerang macan', () => {
  const g = room('pawang');
  g.p.ally = pet(23, 15, { hp: 1 });
  foe(g, 'genderuwo', 24, 15, { energy: 99 });
  act(g, { type: 'wait' });
  assert.equal(g.p.ally, null);
  assert.equal(g.p.hp, g.p.maxhp);
});

test('Nyi Blorong menutup tangga sampai ia kalah', () => {
  const g = room(); g.depth = 4;
  g.tiles[at(20, 15)] = T.STAIRS;
  const m = foe(g, 'blorong', 21, 15, { hp: 1, stun: 9 });
  assert.equal(act(g, { type: 'descend' }), false);
  assert.equal(g.depth, 4);
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.ok(!g.monsters.includes(m) && g.items.some((i) => i.k === 'sakti'));
  while (g.p.perks) act(g, { type: 'perk', k: g.p.perks[0] });
  act(g, { type: 'descend' });
  assert.equal(g.depth, 5);
});

test('Nyi Blorong hanya muncul sekali, di lantai 4', () => {
  for (let i = 0; i < 40; i++) {
    const g = newGame({ seed: `ular-${i}` });
    for (let d = 1; d < 8; d++) {
      assert.equal(g.monsters.filter((m) => m.k === 'blorong').length, d === 4 ? 1 : 0);
      g.monsters = [];
      const s = g.tiles.indexOf(T.STAIRS);
      g.p.x = s % W; g.p.y = (s / W) | 0;
      act(g, { type: 'descend' });
    }
  }
});

test('altar hanya menerima satu persembahan yang mampu dibayar', () => {
  const setup = () => { const g = room(); g.props.push({ k: 'sesajen', x: 21, y: 15 }); return g; };
  let g = setup();
  assert.equal(act(g, { type: 'offer', k: 'kepeng' }), false);
  g.p.gold = 200;
  act(g, { type: 'offer', k: 'kepeng' });
  assert.deepEqual([g.p.weapon.plus, g.p.gold], [1, 100]);
  assert.equal(act(g, { type: 'offer', k: 'darah' }), false);
  g = setup(); g.p.maxhp = 18;
  assert.equal(act(g, { type: 'offer', k: 'darah' }), false);
  g.p.maxhp = g.p.hp = 34;
  act(g, { type: 'offer', k: 'darah' });
  assert.equal(g.p.maxhp, 28);
  assert.equal(g.p.perks.length, 3);
  assert.equal(g.p.level, 1);
  g = setup();
  act(g, { type: 'offer', k: 'sumpah' });
  assert.equal(g.monsters.length, 3);
});

test('save dari versi pertama masih bisa dilanjutkan', () => {
  const old = newGame({ seed: 'lama' });
  delete old.p.ally; delete old.p.perks; old.ally = null; old.perks = null; delete old.slain; delete old.offered;
  const g = restore(JSON.stringify(old));
  for (let i = 0; i < 200 && !g.over; i++) act(g, decide(g));
  assert.ok(g.turn > 0);
});

test('prasasti diberikan sekali dan catatan rusak tidak bikin error', () => {
  const g = room(), total = readTotals('{rusak');
  assert.deepEqual(newlyEarned(g, total), []);
  g.kills = 1;
  assert.deepEqual(newlyEarned(g, total), ['pertama']);
  total.have.push('pertama');
  assert.deepEqual(newlyEarned(g, total), []);
  total.wins = ['pendekar', 'dukun', 'pemburu'];
  g.p.cls = 'pawang'; g.over = { win: true };
  assert.ok(newlyEarned(g, total).includes('semua'));
});

const wield = (g, k) => { g.p.weapon = { k, plus: 0 }; };

test('tombak menembus ke musuh di belakang, golok tidak', () => {
  for (const [k, pierces] of [['tombak', true], ['golok', false]]) {
    const g = room(); wield(g, k);
    foe(g, 'tikus', 21, 15, { stun: 5 });
    const back = foe(g, 'tikus', 22, 15, { stun: 5 });
    act(g, { type: 'move', dx: 1, dy: 0 });
    assert.equal(back.hp < 20, pierces, k);
  }
});

test('racun keris tetap menggerogoti setelah serangan, dan bisa membunuh', () => {
  const g = room(); wield(g, 'keris');
  const m = foe(g, 'genderuwo', 21, 15, { hp: 40, maxhp: 40, stun: 9 });
  act(g, { type: 'move', dx: 1, dy: 0 });
  const after = m.hp;
  act(g, { type: 'wait' });
  assert.ok(m.hp < after);
  m.hp = 1;
  act(g, { type: 'wait' });
  assert.ok(!g.monsters.includes(m));
  assert.equal(g.kills, 1);
});

test('siluman pilihan lebih kuat dan selalu menjatuhkan barang', () => {
  for (const kind of ['ganas', 'gesit', 'kebal']) {
    const g = room(), plain = foe(g, 'pocong', 12, 6), m = foe(g, 'pocong', 21, 15, { stun: 5 });
    promote(g, m, kind);
    const a = foeStats(plain), b = foeStats(m);
    assert.ok(m.maxhp > plain.maxhp && b.atk + b.def + b.speed >= a.atk + a.def + a.speed);
    m.hp = 1;
    act(g, { type: 'move', dx: 1, dy: 0 });
    assert.equal(g.items.length, 1, kind);
    assert.equal(g.elites, 1);
  }
});

test('Goa Tanpa Dasar hanya terbuka setelah menang, dan makin dalam makin kuat', () => {
  const g = newGame({ seed: 'dalam' });
  assert.equal(delve(g), false);
  g.depth = 8; g.over = { win: true };
  assert.equal(delve(g), true);
  assert.deepEqual([g.depth, g.over, g.endless], [9, null, true]);
  const guards = {};
  for (let d = 9; d < 25; d++) {
    const b = g.monsters.find((m) => m.k === 'buto' || m.k === 'blorong');
    if (b) guards[d] = b.k;
    assert.ok(g.monsters.every((m) => m.pow > 1));
    g.monsters = [];
    const s = g.tiles.indexOf(T.STAIRS);
    g.p.x = s % W; g.p.y = (s / W) | 0;
    act(g, { type: 'descend' });
  }
  assert.deepEqual(guards, { 12: 'blorong', 16: 'buto', 20: 'blorong', 24: 'buto' });
});

test('Buto Ijo di Goa Tanpa Dasar membuka tangga, bukan memenangkan game lagi', () => {
  const g = room(); g.depth = 16; g.endless = true;
  g.tiles[at(20, 15)] = T.STAIRS;
  foe(g, 'buto', 21, 15, { hp: 1, stun: 5 });
  assert.equal(act(g, { type: 'descend' }), false);
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.ok(!g.items.some((i) => i.k === 'mustika'));
  while (g.p.perks) act(g, { type: 'perk', k: g.p.perks[0] });
  act(g, { type: 'descend' });
  assert.equal(g.depth, 17);
});

test('tenaga pamungkas terisi dari kemenangan dan habis saat dipakai', () => {
  const g = room('dukun');
  foe(g, 'tikus', 21, 15, { hp: 1 });
  assert.equal(act(g, { type: 'ultimate' }), false);
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.ok(g.p.ki > 0 && g.p.ki < 100);
  g.p.ki = 100;
  const foes = [foe(g, 'tikus', 23, 15), foe(g, 'tikus', 17, 13)];
  assert.equal(act(g, { type: 'ultimate' }), true);
  assert.ok(foes.every((m) => m.hp < 20));
  assert.ok(g.p.ki < 100);
});

test('pamungkas tidak terbuang kalau tidak ada musuh', () => {
  for (const cls of ['pendekar', 'dukun', 'pemburu', 'pawang']) {
    const g = room(cls); g.p.ki = 100;
    assert.equal(act(g, { type: 'ultimate' }), false);
    assert.equal(g.p.ki, 100);
    foe(g, 'genderuwo', 23, 15, { hp: 60, maxhp: 60 });
    assert.equal(act(g, { type: 'ultimate' }), true, cls);
  }
});

test('Amuk menguatkan serangan lalu reda', () => {
  const g = room(); g.p.ki = 100;
  const before = stats(g).atk;
  foe(g, 'tikus', 26, 15, { stun: 30 });
  act(g, { type: 'ultimate' });
  assert.ok(stats(g).atk > before);
  for (let i = 0; i < 6; i++) act(g, { type: 'wait' });
  assert.equal(stats(g).atk, before);
});

test('warga baru bisa dibebaskan setelah siluman di sekitarnya kalah', () => {
  const g = room(); g.p.hp = 10;
  g.props.push({ k: 'warga', x: 21, y: 15 });
  const m = foe(g, 'tikus', 15, 15);
  assert.equal(act(g, { type: 'move', dx: 1, dy: 0 }), false);
  g.monsters.splice(g.monsters.indexOf(m), 1);
  assert.equal(act(g, { type: 'move', dx: 1, dy: 0 }), true);
  assert.equal(g.saved, 1);
  assert.ok(g.p.hp > 10 && g.items.length === 2 && !g.props.length);
});

test('tuyul yang kabur tidak menghalangi pembebasan warga', () => {
  const g = room();
  g.props.push({ k: 'warga', x: 21, y: 15 });
  foe(g, 'tuyul', 25, 15, { loot: 10 });
  assert.equal(act(g, { type: 'move', dx: 1, dy: 0 }), true);
  assert.equal(g.saved, 1);
});

test('tuyul yang kabur tidak menyumbat lorong bagi siluman lain', () => {
  const g = room();
  g.tiles = g.tiles.map((t, i) => (t && ((i / W) | 0) !== 15 ? T.WALL : t));
  foe(g, 'tuyul', 23, 15, { loot: 10 });
  const m = foe(g, 'pocong', 24, 15);
  for (let i = 0; i < 6; i++) act(g, { type: 'wait' });
  assert.equal(Math.abs(m.x - g.p.x), 1);
});

test('petunjuk mengikuti situasi dan tidak berulang', () => {
  const g = room(), seen = new Set();
  const first = nextTip(g, seen);
  seen.add(first.id);
  assert.equal(nextTip(g, seen), null);
  foe(g, 'tikus', 23, 15);
  assert.equal(nextTip(g, seen).id, 'musuh');
  seen.add('musuh');
  g.p.hp = 5;
  assert.equal(nextTip(g, seen).id, 'jamu');
});

const swinging = (g, more) => foe(g, 'tikus', 21, 15, { windup: 'hit', aim: [[20, 15]], ...more });

test('ayunan bisa dihindari dengan menyingkir atau berguling, dan sakit kalau diam', () => {
  const [stay, step, roll] = [room(), room(), room()];
  for (const g of [stay, step, roll]) swinging(g);
  act(stay, { type: 'wait' });
  act(step, { type: 'move', dx: -1, dy: 0 });
  act(roll, { type: 'roll', dx: 1, dy: 0 });
  assert.ok(stay.p.hp < stay.p.maxhp);
  assert.equal(step.p.hp, step.p.maxhp);
  assert.equal(roll.p.hp, roll.p.maxhp);
  assert.equal(roll.p.x, 22, 'berguling menembus musuh');
});

test('berguling di tempat sempit tetap kebal walau mendarat di petak merah', () => {
  const g = room();
  swinging(g, { aim: [[20, 15], [18, 15]] });
  act(g, { type: 'roll', dx: -1, dy: 0 });
  assert.equal(g.p.x, 18);
  assert.equal(g.p.hp, g.p.maxhp);
  assert.equal(g.p.rolling, false);
});

test('siluman cepat tidak mengayun dan menghantam dalam satu giliran', () => {
  for (let i = 0; i < 40; i++) {
    const g = room(), m = foe(g, 'ular', 21, 15, { energy: 99 });
    g.rng += i * 7919;
    act(g, { type: 'wait' });
    if (m.windup) assert.ok(m.aim.some(([x, y]) => x === g.p.x && y === g.p.y));
    else assert.ok(!g.events.some((e) => e.t === 'windup'));
  }
});

test('stamina habis menahan serangan, dan pulih saat tidak menyerang', () => {
  const g = room(), hit = { type: 'move', dx: 1, dy: 0 };
  foe(g, 'tikus', 21, 15, { hp: 900, maxhp: 900, stun: 99 });
  assert.deepEqual([1, 2, 3, 4].map(() => act(g, hit)), [true, true, true, false]);
  const { turn } = g;
  act(g, { type: 'roll' });
  assert.equal(g.turn, turn, 'berguling juga butuh stamina');
  act(g, { type: 'wait' });
  assert.equal(act(g, hit), true);
});

test('musuh yang pingsan batal mengayun, dan yang mati menghapus petak merahnya', () => {
  const g = room(), m = swinging(g, { stun: 1 });
  assert.equal(danger(g).length, 1);
  act(g, { type: 'wait' });
  assert.equal(danger(g).length, 0);
  assert.equal(g.p.hp, g.p.maxhp);
  Object.assign(m, { hp: 1, windup: 'hit', aim: [[20, 15]] });
  act(g, { type: 'move', dx: 1, dy: 0 });
  assert.equal(danger(g).length, 0);
});

test('tidak ada siluman yang mati sekali pukul oleh jagoan baru', () => {
  for (const cls of Object.keys(CLASSES)) for (const k of Object.keys(MONSTERS)) {
    const g = room(cls), m = foe(g, k, 21, 15, { hp: MONSTERS[k].hp, maxhp: MONSTERS[k].hp, awake: false });
    act(g, { type: 'move', dx: 1, dy: 0 });
    assert.ok(m.hp > 0, `${cls} vs ${k}`);
  }
});

test('save lama tanpa stamina tetap bisa dibuka', () => {
  const g = newGame({ seed: 'lama' });
  delete g.p.stamina;
  assert.equal(restore(JSON.stringify(g)).p.stamina, 100);
});

test('sabetan: kena kalau diam atau membalas, luput kalau menyingkir atau berguling', () => {
  const jab = () => { const g = room(); foe(g, 'tikus', 21, 15, { hp: 900, maxhp: 900, windup: 'sabet', aim: [[20, 15]], energy: -1e6 }); return g; };
  const hurt = (g) => g.p.hp < g.p.maxhp;
  const [late, trade, step, roll] = [jab(), jab(), jab(), jab()];
  landJabs(late);
  assert.ok(hurt(late));
  assert.equal(late.turn, 0, 'tidak memakan giliran');
  assert.equal(danger(late).length, 0);
  act(trade, { type: 'move', dx: 1, dy: 0 });
  act(step, { type: 'move', dx: -1, dy: 0 });
  act(roll, { type: 'roll', dx: 0, dy: 1 });
  assert.deepEqual([trade, step, roll].map(hurt), [true, false, false]);
});
