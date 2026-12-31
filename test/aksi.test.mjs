import test from 'node:test';
import assert from 'node:assert/strict';
import { FOES, HERO, newDuel, press, step, touches, waveFoes } from '../src/aksi.js';
import { T, at } from '../src/map.js';

const STOP = [0, 0];
/** Arena berisi tepat satu siluman `foe` [jenis, x, y, ...ubahan], atau kosong. Gelombang berikutnya tidak pernah datang. */
const duel = (hero = {}, foe = null) => {
  const g = newDuel('tes');
  Object.assign(g.p, hero);
  const [base] = g.foes;
  g.foes = foe ? [{ ...base, k: foe[0], x: foe[1], y: foe[2], r: FOES[foe[0]].r, hp: FOES[foe[0]].hp, maxhp: FOES[foe[0]].hp, doing: 'kejar', ...foe[3] }] : [];
  g.clearAt = Infinity;
  return g;
};
const IDLE = { doing: 'lengah', rest: Infinity };
const run = (g, dir, ms, each = () => {}) => { for (let t = 0; t < ms && !g.over; t += 16) { step(g, dir, 16); each(); } };
const until = (g, dir, done, ms = 4000) => { for (let t = 0; t < ms && !done(); t += 8) step(g, dir, 8); assert.ok(done(), 'tidak pernah terjadi'); };
const lost = (g) => g.p.maxhp - g.p.hp;

/** Tidak ada badan yang masuk dinding atau badan lain, kecuali Pocong yang sedang di udara. */
function solid(g) {
  const all = [g.p, ...g.foes].filter((b) => !b.air);
  for (const b of all) for (let y = Math.round(b.y) - 1; y <= Math.round(b.y) + 1; y++) for (let x = Math.round(b.x) - 1; x <= Math.round(b.x) + 1; x++) {
    if (g.tiles[at(x, y)] !== T.WALL) continue;
    const d = Math.hypot(b.x - Math.max(x - 0.5, Math.min(b.x, x + 0.5)), b.y - Math.max(y - 0.5, Math.min(b.y, y + 0.5)));
    assert.ok(d >= b.r - 1e-5, `${b.k || 'jagoan'} masuk dinding di ${x},${y}`);
  }
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 1e-5, `${a.k || 'jagoan'} menembus ${b.k}`)));
}

test('gerak acak di tengah kepungan tidak pernah menembus dinding atau badan', () => {
  let n = 7;
  const rnd = (k) => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor((n / 2147483648) * k); };
  for (let game = 0; game < 24; game++) {
    const g = newDuel(game);
    g.p.hp = 1e6;
    if (game > 7) { g.foes = []; g.wave = game; g.clearAt = -1e6; }
    for (let i = 0; i < 80; i++) {
      if (!rnd(3)) press(g, rnd(2) ? 'guling' : 'tebas');
      run(g, [rnd(3) - 1, rnd(3) - 1], 160, () => solid(g));
    }
  }
});

test('diagonal secepat lurus, dan menebas memperlambat jalan', () => {
  const far = (dir, attack) => { const g = duel({ x: 20, y: 13 }); if (attack) press(g, 'tebas'); run(g, dir, 160); return Math.hypot(g.p.x - 20, g.p.y - 13); };
  assert.ok(Math.abs(far([1, 0]) - far([1, 1])) < 1e-6);
  const slow = far([1, 0], true) / far([1, 0]);
  assert.ok(Math.abs(slow - HERO.slash.slow) < 0.02, `${slow}`);
});

test('satu klik satu tebasan ke arah WASD, atau arah terakhir', () => {
  const swing = (dir, face) => { const g = duel({ x: 20, y: 14, face }, ['tikus', 21, 14, IDLE]); press(g, 'tebas'); run(g, dir, 800); return 20 - g.foes[0].hp; };
  assert.equal(swing([1, 0], [-1, 0]), 7, 'kena sekali saja');
  assert.equal(swing(STOP, [1, 0]), 7, 'tanpa WASD memakai arah terakhir');
  assert.equal(swing([-1, 0], [1, 0]), 0, 'menebas membelakangi musuh');
});

test('satu tebasan mengenai semua yang tersentuh', () => {
  const g = duel({ x: 20, y: 14, face: [1, 0] }, ['tikus', 21, 13.6, IDLE]);
  g.foes.push({ ...g.foes[0], y: 14.4 });
  press(g, 'tebas');
  run(g, STOP, 200);
  assert.deepEqual(g.foes.map((f) => f.hp), [13, 13]);
});

test('tebasan tidak menembus tiang', () => {
  const g = duel();
  assert.equal(g.tiles[at(17, 12)], T.WALL);
  const slash = { reach: 3, half: 1 }, foe = { x: 18, y: 12, r: 0.36 };
  assert.equal(touches(g, { x: 16, y: 12 }, [1, 0], slash, foe), false);
  assert.equal(touches(g, { x: 16, y: 13 }, [1, 0], slash, { ...foe, y: 13 }), true);
});

test('diam kena tiap siluman, dan berguling saat serangan datang selamat', () => {
  for (const [k, x] of [['tikus', 21.2], ['celeng', 23], ['pocong', 22], ['leak', 23]]) {
    const still = duel({ x: 20, y: 14 }, [k, x, 14]);
    until(still, STOP, () => lost(still) > 0);
    assert.equal(lost(still), FOES[k].atk - still.p.def, k);

    const g = duel({ x: 20, y: 14 }, [k, x, 14]);
    until(g, STOP, () => g.foes[0].doing === 'serang');
    // Tunggu sampai serangannya hampir sampai, lalu berguling ke samping.
    if (k === 'leak') until(g, STOP, () => g.bolts[0]?.x < 21.2);
    press(g, 'guling');
    until(g, [0, -1], () => g.foes[0].doing === 'lengah');
    run(g, STOP, 400);
    assert.equal(lost(g), 0, k);
  }
});

test('Babi Ngepet yang meleset ke dinding lengah lebih lama', () => {
  const g = duel({ x: 18, y: 14 }, ['celeng', 21, 14]);
  until(g, STOP, () => g.foes[0].t >= FOES.celeng.turn && g.foes[0].doing === 'ancang');
  until(g, [0, -1], () => g.foes[0].doing === 'lengah');
  assert.equal(lost(g), 0);
  assert.equal(g.foes[0].rest, FOES.celeng.dazed);
  assert.ok(g.foes[0].x < 14.1, 'berhenti di dinding');
});

test('api Leak berhenti di dinding dan tiang', () => {
  const g = duel({ x: 20, y: 16, hp: 1e6 }, ['leak', 24, 11, IDLE]);
  g.bolts.push({ x: 20, y: 12, r: 0.18, aim: [-1, 0], atk: 9, speed: 8 });
  run(g, STOP, 260);
  assert.equal(g.bolts.length, 1);
  run(g, STOP, 200);
  assert.equal(g.bolts.length, 0, 'habis di tiang 17,12');
});

test('stamina habis menahan tebasan, lalu pulih sendiri', () => {
  const g = duel();
  let swings = 0;
  for (let i = 0; i <= HERO.max / HERO.slash.cost; i++) { press(g, 'tebas'); run(g, STOP, HERO.slash.end + 16); swings += g.events.filter((e) => e.t === 'slash').length; g.events.length = 0; }
  assert.equal(swings, Math.floor(HERO.max / HERO.slash.cost), 'klik terakhir tidak punya tenaga');
  run(g, STOP, 3500);
  assert.equal(g.p.stamina, HERO.max);
});

test('siluman memutari tiang untuk mengejar', () => {
  const g = duel({ x: 16, y: 12 }, ['tikus', 18, 12]);
  run(g, STOP, 15000, () => solid(g));
  assert.equal(g.over, true);
});

test('gelombang habis: nyawa pulih sebagian, lalu gelombang berikutnya datang', () => {
  const g = duel({ x: 20, y: 14, hp: 10 }, ['tikus', 21, 14, { ...IDLE, hp: 1 }]);
  press(g, 'tebas');
  run(g, STOP, 200);
  assert.deepEqual([g.foes.length, g.kills, g.p.hp], [0, 1, 22]);
  run(g, STOP, 1600);
  assert.deepEqual([g.wave, g.foes.map((f) => f.k)], [2, ['tikus', 'tikus']]);
});

test('gelombang acak makin berat dan tidak pernah lebih dari enam siluman', () => {
  const g = newDuel(1), weight = (n) => waveFoes(g, n).reduce((sum, k) => sum + FOES[k].cost, 0);
  for (let n = 9; n < 60; n++) assert.ok(waveFoes(g, n).length <= 6 && waveFoes(g, n).length > 0);
  const avg = (n) => Array.from({ length: 50 }, () => weight(n)).reduce((a, b) => a + b) / 50;
  assert.ok(avg(9) < avg(11) && avg(11) < avg(14));
});
