import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../tools/bot.mjs';
import { CLASSES } from '../src/data.js';
import { T, at, inside } from '../src/map.js';

// Bot memainkan game utuh; aturan dasar diperiksa setelah setiap aksi.
for (const cls of Object.keys(CLASSES)) {
  test(`${cls}: game utuh selalu selesai dan state-nya selalu wajar`, () => {
    for (let i = 0; i < 8; i++) {
      const { g } = play({ cls, seed: `uji-${i}` }, {
        check(s) {
          const spots = s.monsters.map((m) => at(m.x, m.y));
          assert.equal(new Set(spots).size, spots.length, 'dua musuh di satu petak');
          assert.ok(!spots.includes(at(s.p.x, s.p.y)), 'musuh menumpuk di atas pemain');
          if (s.ally) assert.ok(!spots.includes(at(s.ally.x, s.ally.y)) && !(s.ally.x === s.p.x && s.ally.y === s.p.y) && s.ally.hp > 0, 'macan bertumpuk');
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
