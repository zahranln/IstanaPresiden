import test from 'node:test';
import assert from 'node:assert/strict';
import { H, T, W, at, distances, fov, generate } from '../src/map.js';

test('tiap lantai terhubung penuh dan berpagar dinding', () => {
  for (let i = 0; i < 400; i++) {
    const m = generate({ rng: i * 7919 }, { arena: i % 10 === 0, theme: i % 2 ? 'air' : 'batu' });
    const d = distances(...m.start, (x, y) => m.tiles[at(x, y)] !== T.WALL);
    m.tiles.forEach((t, j) => {
      if (t !== T.WALL) assert.ok(d[j] >= 0, `seed ${i}: petak ${j} terputus`);
      const x = j % W, y = (j / W) | 0;
      if (!x || !y || x === W - 1 || y === H - 1) assert.equal(t, T.WALL);
    });
  }
});

test('seed yang sama menghasilkan lantai yang sama', () => {
  assert.deepEqual(generate({ rng: 42 }), generate({ rng: 42 }));
  assert.notDeepEqual(generate({ rng: 42 }).tiles, generate({ rng: 43 }).tiles);
});

test('pandangan tertahan dinding', () => {
  const tiles = new Array(W * H).fill(T.FLOOR);
  for (let y = 0; y < H; y++) tiles[at(12, y)] = T.WALL;
  const see = fov(tiles, 10, 10, 8);
  assert.ok(see.has(at(12, 10)), 'dindingnya sendiri terlihat');
  assert.ok(!see.has(at(13, 10)), 'di balik dinding tidak');
  assert.ok(see.has(at(4, 10)));
});
