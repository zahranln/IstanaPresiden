import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../tools/bot.mjs';
import { CLASSES } from '../src/data.js';
import { T, at, inside } from '../src/map.js';

test('Goa Tanpa Dasar selalu bisa dituruni dan akhirnya mengalahkan bot', () => {
  // Bot dibekali badan kuat supaya pasti melewati Buto Ijo, apa pun setelan angkanya.
  const setup = (g) => { g.p.hp = g.p.maxhp = 160; g.p.atk += 6; g.p.def += 3; };
  let deepest = 0;
  for (let i = 0; i < 3; i++) {
    const { g } = play({ cls: 'pendekar', seed: `dasar-${i}` }, { endless: true, maxSteps: 25000, setup });
    assert.ok(g.over, `seed dasar-${i} macet di lantai ${g.depth}`);
    assert.equal(g.over.win, false);
    deepest = Math.max(deepest, g.depth);
  }
  assert.ok(deepest > 8);
});

// Bot memainkan game utuh; aturan dasar diperiksa setelah setiap aksi.
for (const cls of Object.keys(CLASSES)) {
  test(`${cls}: game utuh selalu selesai dan state-nya selalu wajar`, () => {
    for (let i = 0; i < 8; i++) {
      const { g } = play({ cls, seed: `uji-${i}` }, {
        check(s) {
          const spots = s.monsters.map((m) => at(m.x, m.y));
          assert.equal(new Set(spots).size, spots.length, 'dua musuh di satu petak');
          assert.ok(!spots.includes(at(s.p.x, s.p.y)), 'musuh menumpuk di atas pemain');
          if (s.p.ally) assert.ok(!spots.includes(at(s.p.ally.x, s.p.ally.y)) && !(s.p.ally.x === s.p.x && s.p.ally.y === s.p.y) && s.p.ally.hp > 0, 'macan bertumpuk');
          assert.ok(s.monsters.every((m) => m.hp > 0 && inside(m.x, m.y)));
          assert.ok(s.p.hp <= s.p.maxhp && s.p.gold >= 0 && Number.isInteger(s.p.hp));
          assert.notEqual(s.tiles[at(s.p.x, s.p.y)], T.WALL);
          assert.ok(s.p.bag.every((b) => b.n === undefined || b.n > 0));
        },
      });
      assert.ok(g.over, `seed uji-${i} tidak selesai`);
    }
  });
}
