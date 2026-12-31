import test from 'node:test';
import assert from 'node:assert/strict';
import { HERO, RAT, newDuel, press, step, touches } from '../src/aksi.js';
import { T, at } from '../src/map.js';

const STOP = [0, 0];
const duel = (hero = {}, rat = null) => {
  const g = newDuel();
  Object.assign(g.p, hero);
  if (rat) Object.assign(g.rat, rat); else { g.rat = null; g.ratAt = Infinity; }
  return g;
};
const run = (g, dir, ms, each = () => {}) => { for (let t = 0; t < ms && !g.over; t += 16) { step(g, dir, 16); each(); } };

/** Jarak lingkaran ke dinding dan ke badan lain tidak pernah negatif. */
function solid(g) {
  for (const b of [g.p, g.rat].filter(Boolean)) for (let y = Math.round(b.y) - 1; y <= Math.round(b.y) + 1; y++) for (let x = Math.round(b.x) - 1; x <= Math.round(b.x) + 1; x++) {
    if (g.tiles[at(x, y)] !== T.WALL) continue;
    const d = Math.hypot(b.x - Math.max(x - 0.5, Math.min(b.x, x + 0.5)), b.y - Math.max(y - 0.5, Math.min(b.y, y + 0.5)));
    assert.ok(d >= b.r - 1e-6, `badan masuk dinding di ${x},${y}`);
  }
  if (g.rat) assert.ok(Math.hypot(g.p.x - g.rat.x, g.p.y - g.rat.y) >= g.p.r + g.rat.r - 1e-5, 'badan saling menembus');
}

test('gerak dan guling acak tidak pernah menembus dinding atau badan musuh', () => {
  let n = 7;
  const rnd = (k) => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor((n / 2147483648) * k); };
  for (let game = 0; game < 30; game++) {
    const g = newDuel();
    g.p.hp = 1e6;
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
  const foe = { x: 21, y: 14, doing: 'lengah', t: -1e6 };
  const at20 = (dir, face) => { const g = duel({ x: 20, y: 14, face }, foe); press(g, 'tebas'); run(g, dir, 800); return foe && g.rat.maxhp - g.rat.hp; };
  assert.equal(at20([1, 0], [-1, 0]), 7, 'kena sekali saja');
  assert.equal(at20(STOP, [1, 0]), 7, 'tanpa WASD memakai arah terakhir');
  assert.equal(at20([-1, 0], [1, 0]), 0, 'menebas membelakangi musuh');
});

test('tebasan tidak menembus tiang', () => {
  const g = duel({}, { x: 18, y: 12 });
  assert.equal(g.tiles[at(17, 12)], T.WALL);
  const slash = { reach: 3, half: 1 };
  assert.equal(touches(g, { x: 16, y: 12 }, [1, 0], slash, g.rat), false);
  assert.equal(touches(g, { x: 16, y: 13 }, [1, 0], slash, { ...g.rat, y: 13 }), true);
});

test('diam kena gigit; berguling tepat waktu selamat', () => {
  const bite = (dodge) => {
    const g = duel({ x: 20, y: 14 }, { x: 21.2, y: 14 });
    run(g, STOP, RAT.windup - 60);
    if (dodge) press(g, 'guling');
    run(g, dodge ? [-1, 0] : STOP, 300);
    return g.p.maxhp - g.p.hp;
  };
  assert.equal(bite(false), 10);
  assert.equal(bite(true), 0);
});

test('stamina habis menahan tebasan, lalu pulih sendiri', () => {
  const g = duel();
  let swings = 0;
  for (let i = 0; i <= HERO.max / HERO.slash.cost; i++) { press(g, 'tebas'); run(g, STOP, HERO.slash.end + 16); swings += g.events.filter((e) => e.t === 'slash').length; g.events.length = 0; }
  assert.equal(swings, Math.floor(HERO.max / HERO.slash.cost), 'klik terakhir tidak punya tenaga');
  run(g, STOP, 3500);
  assert.equal(g.p.stamina, HERO.max);
});

test('tikus memutari tiang, mengalahkan yang diam, dan tikus baru muncul setelah mati', () => {
  const g = duel({ x: 16, y: 12 }, { x: 18, y: 12 });
  run(g, STOP, 15000, () => solid(g));
  assert.equal(g.over, true);
  const h = duel({ x: 20, y: 14 }, { x: 21, y: 14, hp: 1 });
  press(h, 'tebas');
  run(h, STOP, 200);
  assert.deepEqual([h.rat, h.kills], [null, 1]);
  run(h, STOP, 1500);
  assert.equal(h.rat.hp, h.rat.maxhp);
});
