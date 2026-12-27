import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP_MS, stride } from '../src/stride.js';

/** Jalankan `ms` milidetik dengan tombol ditahan; petak pindah seperti yang dilakukan game. */
function walk(map, start, dir, ms, me = { x: start[0], y: start[1] }) {
  const p = { x: start[0], y: start[1] }, blocked = (x, y) => map[y]?.[x] !== '.';
  let turns = 0;
  for (let t = 0; t < ms; t += 16) {
    const move = stride(me, p, dir, 16, blocked);
    if (move) { p.x += move[0]; p.y += move[1]; turns++; assert.ok(!blocked(p.x, p.y), 'masuk dinding'); }
    assert.ok(Math.abs(me.x - p.x) <= 1 && Math.abs(me.y - p.y) <= 1);
  }
  return { me, p, turns };
}
const HALL = ['######', '#....#', '#....#', '#....#', '######'];

test('ketukan singkat hanya menggeser sedikit dan tidak memakan giliran', () => {
  const { me, turns } = walk(HALL, [2, 2], [1, 0], 48);
  assert.ok(me.x > 2.1 && me.x < 2.45);
  assert.equal(turns, 0);
});

test('tombol ditahan: jalan terus, satu giliran tiap batas petak, berhenti di dinding', () => {
  const { me, p, turns } = walk(HALL, [1, 2], [1, 0], STEP_MS * 6);
  assert.deepEqual([p.x, turns], [4, 3]);
  assert.ok(me.x <= 4.21);
});

test('diagonal di pojok tidak menembus dinding', () => {
  for (const dir of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const { me } = walk(HALL, [2, 2], dir, STEP_MS * 12);
    assert.ok(me.x >= 0.79 && me.x <= 4.21 && me.y >= 0.79 && me.y <= 3.21);
  }
});

test('pintu selebar satu petak bisa dimasuki walau posisinya agak miring', () => {
  const door = ['##.##', '##.##', '#...#', '#...#', '#####'];
  assert.equal(walk(door, [2, 2], [0, -1], STEP_MS * 4, { x: 2.45, y: 2 }).p.y, 0);
  assert.equal(walk(door, [1, 2], [0, -1], STEP_MS * 5, { x: 1.4, y: 2 }).p.y, 0);
});

test('petak berubah tanpa tombol: meluncur ke tengah, dan pindah lantai langsung sampai', () => {
  const me = { x: 2.4, y: 2 }, open = () => false;
  for (let t = 0; t < STEP_MS * 2; t += 16) assert.equal(stride(me, { x: 3, y: 2 }, [0, 0], 16, open), null);
  assert.deepEqual([me.x, me.y, me.moving], [3, 2, false]);
  stride(me, { x: 30, y: 20 }, [0, 0], 16, open);
  assert.deepEqual([me.x, me.y], [30, 20]);
});
