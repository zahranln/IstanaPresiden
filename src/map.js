import { chance, int, pick } from './rng.js';

export const W = 44, H = 30;
export const T = { WALL: 0, FLOOR: 1, DOOR: 2, STAIRS: 3, WATER: 4, TRAP: 5 };
export const at = (x, y) => y * W + x;
export const inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];

const center = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];

/** Buat satu lantai. Hasilnya selalu terhubung penuh (lihat test/map.test.mjs). */
export function generate(h, { arena = false, theme = 'batu' } = {}) {
  const tiles = new Array(W * H).fill(T.WALL);
  const roomOf = new Array(W * H).fill(-1);
  const rooms = arena
    ? [{ x: 3, y: 12, w: 6, h: 6 }, { x: 16, y: 5, w: 22, h: 20, round: true }]
    : placeRooms(h);

  rooms.forEach((r, i) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const nx = (x + 0.5 - r.x) / r.w * 2 - 1, ny = (y + 0.5 - r.y) / r.h * 2 - 1;
      if (r.round && nx * nx + ny * ny > 1.02) continue;
      tiles[at(x, y)] = T.FLOOR;
      roomOf[at(x, y)] = i;
    }
  });

  // Sambungkan tiap ruang ke ruang terdekat yang sudah tersambung, lalu tambah jalan memutar.
  const joined = [0];
  for (let i = 1; i < rooms.length; i++) {
    const near = joined.reduce((a, b) => (gap(rooms[a], rooms[i]) <= gap(rooms[b], rooms[i]) ? a : b));
    corridor(h, tiles, rooms[near], rooms[i]);
    joined.push(i);
  }
  if (!arena) for (let n = 0; n < 3; n++) corridor(h, tiles, pick(h, rooms), pick(h, rooms));

  if (!arena) addDoors(h, tiles, roomOf);
  if (theme === 'air') for (let n = 0; n < 5; n++) puddle(h, tiles, pick(h, rooms));

  const start = center(rooms[0]);
  const far = rooms.slice(1).reduce((a, b) => (gap(rooms[0], a) >= gap(rooms[0], b) ? a : b));
  const end = center(far);
  tiles[at(...start)] = T.FLOOR;
  tiles[at(...end)] = arena ? T.FLOOR : T.STAIRS;
  return { tiles, rooms, start, end, endRoom: rooms.indexOf(far) };
}

function placeRooms(h) {
  const rooms = [];
  for (let tries = 0; tries < 400 && rooms.length < 11; tries++) {
    const r = { w: int(h, 4, 9), h: int(h, 4, 7), round: chance(h, 0.3) };
    if (r.round) { r.w = Math.max(r.w, 6); r.h = Math.max(r.h, 6); }
    r.x = int(h, 1, W - r.w - 2);
    r.y = int(h, 1, H - r.h - 2);
    const clash = rooms.some((o) => r.x < o.x + o.w + 2 && o.x < r.x + r.w + 2 && r.y < o.y + o.h + 2 && o.y < r.y + r.h + 2);
    if (!clash) rooms.push(r);
  }
  return rooms;
}

function gap(a, b) {
  const [ax, ay] = center(a), [bx, by] = center(b);
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function corridor(h, tiles, a, b) {
  let [x, y] = center(a);
  const [tx, ty] = center(b);
  const dig = () => { if (tiles[at(x, y)] === T.WALL) tiles[at(x, y)] = T.FLOOR; };
  const goX = () => { while (x !== tx) { x += Math.sign(tx - x); dig(); } };
  const goY = () => { while (y !== ty) { y += Math.sign(ty - y); dig(); } };
  if (chance(h, 0.5)) { goX(); goY(); } else { goY(); goX(); }
}

function addDoors(h, tiles, roomOf) {
  const wall = (x, y) => tiles[at(x, y)] === T.WALL;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (tiles[at(x, y)] !== T.FLOOR || roomOf[at(x, y)] >= 0) continue;
    const besideRoom = DIRS.slice(0, 4).some(([dx, dy]) => roomOf[at(x + dx, y + dy)] >= 0);
    const framed = (wall(x - 1, y) && wall(x + 1, y) && !wall(x, y - 1) && !wall(x, y + 1))
      || (wall(x, y - 1) && wall(x, y + 1) && !wall(x - 1, y) && !wall(x + 1, y));
    if (besideRoom && framed && chance(h, 0.45)) tiles[at(x, y)] = T.DOOR;
  }
}

function puddle(h, tiles, r) {
  let x = int(h, r.x, r.x + r.w - 1), y = int(h, r.y, r.y + r.h - 1);
  for (let n = 0; n < 22; n++) {
    if (inside(x, y) && tiles[at(x, y)] === T.FLOOR) tiles[at(x, y)] = T.WATER;
    const [dx, dy] = pick(h, DIRS.slice(0, 4));
    if (inside(x + dx, y + dy) && tiles[at(x + dx, y + dy)] !== T.WALL) { x += dx; y += dy; }
  }
}

/** Shadowcasting rekursif: kembalikan Set indeks petak yang terlihat. */
export function fov(tiles, px, py, radius) {
  const seen = new Set([at(px, py)]);
  const blocks = (x, y) => tiles[at(x, y)] === T.WALL || tiles[at(x, y)] === T.DOOR;
  const cast = (row, start, end, xx, xy, yx, yy) => {
    if (start < end) return;
    for (let j = row, blocked = false; j <= radius && !blocked; j++) {
      let next = start;
      for (let dx = -j; dx <= 0; dx++) {
        const l = (dx - 0.5) / (-j + 0.5), r = (dx + 0.5) / (-j - 0.5);
        if (start < r) continue;
        if (end > l) break;
        const x = px + dx * xx - j * xy, y = py + dx * yx - j * yy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        if (dx * dx + j * j <= radius * radius + 1) seen.add(at(x, y));
        if (blocked) {
          if (blocks(x, y)) { next = r; continue; }
          blocked = false;
          start = next;
        } else if (blocks(x, y) && j < radius) {
          blocked = true;
          cast(j + 1, start, l, xx, xy, yx, yy);
          next = r;
        }
      }
    }
  };
  for (const m of [[1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1], [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1]]) cast(1, 1, 0, ...m);
  return seen;
}

/** BFS delapan arah dari (sx,sy). `open(x,y)` menentukan petak yang boleh dilewati. */
export function distances(sx, sy, open) {
  const dist = new Int16Array(W * H).fill(-1);
  const queue = [at(sx, sy)];
  dist[queue[0]] = 0;
  for (let q = 0; q < queue.length; q++) {
    const x = queue[q] % W, y = (queue[q] / W) | 0;
    for (const [dx, dy] of DIRS) {
      const i = at(x + dx, y + dy);
      if (!inside(x + dx, y + dy) || dist[i] >= 0 || !open(x + dx, y + dy)) continue;
      dist[i] = dist[queue[q]] + 1;
      queue.push(i);
    }
  }
  return dist;
}
