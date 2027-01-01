import test from 'node:test';
import assert from 'node:assert/strict';
import { FOES, newVillage, press, step } from '../src/aksi.js';
import { village } from '../src/desa.js';
import { H, T, W, at } from '../src/map.js';

const STOP = [0, 0];
const run = (g, ms) => { for (let t = 0; t < ms && !g.over; t += 16) step(g, STOP, 16); };
const mid = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** Masuk ke tempat ke-n, lalu habisi silumannya begitu saja. */
const visit = (g, n) => { Object.assign(g.p, mid(g.map.rooms[n])); step(g, STOP, 8); };

test('400 desa acak: semua petak tersambung lewat sisi, berpagar, punya jamu dan gapura', () => {
  for (let i = 0; i < 400; i++) {
    const m = village({ rng: i * 7919 }), seen = new Set([at(m.start.x, m.start.y)]);
    for (const j of seen) for (const d of [1, -1, W, -W]) if (m.tiles[j + d] === T.FLOOR) seen.add(j + d);
    m.tiles.forEach((t, j) => {
      assert.equal(t === T.FLOOR, seen.has(j), `peta ${i}: petak ${j}`);
      const x = j % W, y = (j / W) | 0;
      if (!x || !y || x === W - 1 || y === H - 1) assert.equal(t, T.WALL);
    });
    assert.equal(m.rooms.length, 8);
    assert.ok(m.herbs.length && seen.has(at(m.gate.x, m.gate.y)));
    for (const l of m.lanes) assert.ok(Math.min(l.w, l.h) >= 1 && Math.max(l.w, l.h) >= 3 && (l.w === 3 || l.h === 3));
  }
});

test('siluman biasa tidak memunculkan kabut, dan mengejar sampai ke tempat lain', () => {
  const g = newVillage('kejar'), before = [...g.tiles];
  g.p.hp = 1e6;
  visit(g, 1);
  assert.deepEqual([g.tiles, g.map.fog], [before, []]);
  Object.assign(g.p, g.map.start);
  run(g, 15000);
  assert.ok(Math.hypot(g.foes[0].x - g.p.x, g.foes[0].y - g.p.y) < 3);
});

test('semua siluman satu desa bisa dikumpulkan tanpa bertumpuk', () => {
  for (let i = 0; i < 20; i++) {
    const g = newVillage(i);
    Object.assign(g, { wave: 30 });
    g.p.hp = 1e6;
    for (let n = 1; n < 8; n++) { visit(g, n); run(g, 200); }
    const all = g.foes.filter((f) => !f.air);
    all.forEach((a, j) => all.slice(j + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 1e-5)));
  }
});

test('kabut di tempat bos mengurung sampai siluman habis, lalu jalannya terbuka lagi', () => {
  const g = newVillage('tes'), before = [...g.tiles];
  run(g, 3000);
  assert.equal(g.foes.length, 0, 'tempat awal aman');
  g.map.rooms[1].boss = true;
  visit(g, 1);
  assert.deepEqual(g.foes.map((f) => f.k), ['tikus']);
  const lanes = g.map.lanes.filter((l) => l.ends.includes(1));
  assert.equal(g.map.fog.length, lanes.reduce((n, l) => n + l.w * l.h, 0));
  assert.ok(g.map.fog.every((i) => g.tiles[i] === T.WALL));
  g.foes = [];
  step(g, STOP, 8);
  assert.deepEqual(g.tiles, before);
  run(g, 3000);
  assert.equal(g.foes.length, 0, 'tempat yang sudah bersih tetap bersih');
});

test('siluman selalu muncul di petak kosong, tidak bertumpuk dan tidak di atas jagoan', () => {
  for (let i = 0; i < 60; i++) {
    const g = newVillage(i);
    g.wave = i % 40;
    for (let n = 1; n < 8; n++) {
      visit(g, n);
      const all = [g.p, ...g.foes];
      assert.ok(g.foes.length);
      for (const f of g.foes) assert.equal(g.tiles[at(f.x, f.y)], T.FLOOR);
      all.forEach((a, j) => all.slice(j + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r)));
      g.foes = [];
      step(g, STOP, 8);
    }
  }
});

test('jamu memulihkan hanya kalau terluka', () => {
  const g = newVillage('jamu'), [o] = g.map.herbs, count = g.map.herbs.length, n = g.map.rooms.findIndex((r) => mid(r).x === o.x && mid(r).y === o.y);
  g.p.hp = 5;
  visit(g, n);
  g.foes = [];
  step(g, STOP, 8);
  assert.deepEqual([g.p.hp, g.map.herbs.length], [25, count - 1]);
  g.p.hp = g.p.maxhp;
  g.map.herbs.push({ ...o });
  step(g, STOP, 8);
  assert.equal(g.map.herbs.length, count, 'nyawa penuh tidak menghabiskan jamu');
});

test('gapura membawa ke peta baru, dan kesulitannya berlanjut', () => {
  const g = newVillage('gapura'), old = g.map;
  for (let n = 1; n < 8; n++) { visit(g, n); g.foes = []; step(g, STOP, 8); }
  g.p.hp = 9;
  Object.assign(g.p, old.gate);
  g.foes = [{ k: 'tikus', ...old.start, r: 0.36, hp: 20, maxhp: 20, doing: 'lengah', t: 0, rest: Infinity }];
  step(g, STOP, 8);
  assert.equal(g.map, old, 'tertutup selama masih ada siluman');
  g.foes = [];
  Object.assign(g.p, { x: old.gate.x, y: old.gate.y + 1 });
  for (let t = 0; t < 400 && g.map === old; t += 8) step(g, [0, -1], 8);
  assert.notEqual(g.map, old, 'gapura bisa dimasuki dari bawah');
  assert.deepEqual([g.depth, g.wave, g.p.hp, g.p.x, g.p.y], [2, 7, 9, g.map.start.x, g.map.start.y]);
  visit(g, 1);
  assert.equal(g.wave, 8);
});

test('bertarung acak di desa tidak pernah menembus dinding, kabut, atau badan', () => {
  let n = 3;
  const rnd = (k) => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor((n / 2147483648) * k); };
  for (let i = 0; i < 24; i++) {
    const g = newVillage(i);
    g.p.hp = 1e6;
    g.wave = i;
    visit(g, 1 + (i % 7));
    for (let k = 0; k < 60; k++) {
      if (!rnd(3)) press(g, rnd(2) ? 'guling' : 'tebas');
      const dir = [rnd(3) - 1, rnd(3) - 1];
      for (let t = 0; t < 160; t += 16) {
        step(g, dir, 16);
        for (const b of [g.p, ...g.foes]) {
          if (b.air || FOES[b.k]?.ghost) continue;
          for (let y = Math.round(b.y) - 1; y <= Math.round(b.y) + 1; y++) for (let x = Math.round(b.x) - 1; x <= Math.round(b.x) + 1; x++) {
            if (g.tiles[at(x, y)] !== T.WALL) continue;
            assert.ok(Math.hypot(b.x - Math.max(x - 0.5, Math.min(b.x, x + 0.5)), b.y - Math.max(y - 0.5, Math.min(b.y, y + 0.5))) >= b.r - 1e-5, `${b.k || 'jagoan'} masuk dinding`);
          }
        }
      }
    }
  }
});
