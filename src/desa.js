// Pembuat peta desa malam untuk mode aksi, tanpa DOM. Tiap tempat menempati satu sel dari kisi 3x3, disambung jalan lurus.
import { H, T, W, at } from './map.js';
import { int, pick } from './rng.js';

const COLS = 3, ROWS = 3, CELL = [14, 9];
const PLACES = 8;
const LANE = 3; // lebar jalan, cukup untuk menebas dan berguling
/** Benda padat: lebar dan tinggi dalam petak. Lubang gapura di tengah bawah bisa dilewati. */
const SOLID = { rumah: [4, 2], gapura: [3, 2], sumur: [1, 1], nisan: [1, 1], pohon: [1, 1] };
const FILL = { sumur: ['rumah', 'sumur'], rumah: ['rumah', 'pohon'], kebun: ['pohon'], makam: ['nisan', 'nisan', 'nisan', 'nisan', 'nisan'], hutan: ['pohon', 'pohon', 'pohon'], gapura: ['gapura', 'pohon', 'pohon'] };

/** Tempat bercabang tanpa jalan memutar. rooms[0] tempat mulai, `gate` petak masuk gapura di tempat terjauh. */
export function village(h) {
  for (;;) { const m = attempt(h); if (m) return m; }
}

function attempt(h) {
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => [i % COLS, (i / COLS) | 0]);
  while (cells.length > PLACES) cells.splice(int(h, 0, cells.length - 1), 1);
  const rooms = [], lanes = [];
  const add = ([cx, cy], from) => {
    const w = int(h, 9, 11), hh = int(h, 6, 7);
    rooms.push({ cx, cy, x: 1 + cx * CELL[0] + int(h, 1, CELL[0] - 1 - w), y: 1 + cy * CELL[1] + int(h, 1, CELL[1] - 1 - hh), w, h: hh, from, far: from < 0 ? 0 : rooms[from].far + 1 });
  };
  add(...cells.splice(int(h, 0, cells.length - 1), 1), -1);
  while (cells.length) {
    const [i, c] = pick(h, rooms.flatMap((r, n) => cells.filter(([x, y]) => Math.abs(x - r.cx) + Math.abs(y - r.cy) === 1).map((o) => [n, o])));
    cells.splice(cells.indexOf(c), 1);
    add(c, i);
    lanes.push(lane(h, rooms, i, rooms.length - 1));
  }
  const last = rooms.reduce((a, b) => (b.far > a.far ? b : a));
  const ends = rooms.filter((r, i) => i && r !== last && !rooms.some((o) => o.from === i));
  if (last.far < 3 || !ends.length) return null;

  const tiles = new Array(W * H).fill(T.WALL);
  for (const r of [...rooms, ...lanes]) each(r, (i) => { tiles[i] = T.FLOOR; });
  // Makin jauh dari awal makin sedikit rumah.
  for (const r of rooms) r.k = r.far === 0 ? 'sumur' : r === last ? 'gapura' : pick(h, [['rumah', 'kebun'], ['rumah', 'kebun', 'makam'], ['makam', 'hutan']][Math.min(3, r.far) - 1]);
  const props = [], mid = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
  const keep = [...lanes, ...rooms.map((r) => ({ ...mid(r), w: 1, h: 1 }))]; // jalan dan tengah tempat selalu kosong
  // Selalu ada satu petak kosong di antara benda, jadi tidak ada yang bisa memutus jalan.
  const near = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
  for (const r of rooms) for (const k of FILL[r.k]) {
    const [w, hh] = SOLID[k], spots = [];
    // Yang besar menempel di tepi atas, supaya tidak ada yang berjalan di balik atapnya.
    for (let y = r.y; y <= (w > 1 ? r.y : r.y + r.h - 1); y++) for (let x = r.x; x <= r.x + r.w - w; x++) if (![...keep, ...props].some((o) => near({ x, y, w, h: hh }, o))) spots.push({ k, x, y, w, h: hh });
    if (!spots.length) { if (w > 1) return null; continue; }
    const o = pick(h, spots);
    props.push(o);
    each(o, (i) => { tiles[i] = T.WALL; });
  }
  const g = props.find((o) => o.k === 'gapura'), gate = { x: g.x + 1, y: g.y + 1 };
  tiles[at(gate.x, gate.y)] = T.FLOOR;
  return { tiles, rooms, lanes, props, gate, start: mid(rooms[0]), herbs: ends.map(mid), fog: [], fight: false };
}

/** Panggil `fn` untuk tiap indeks petak di dalam kotak. */
export function each({ x, y, w, h }, fn) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) fn(at(i, j), i, j);
}

function lane(h, rooms, i, j) {
  const [a, b] = [rooms[i], rooms[j]].sort((p, q) => p.cx - q.cx || p.cy - q.cy);
  const slot = (d, len) => int(h, Math.max(a[d], b[d]), Math.min(a[d] + a[len], b[d] + b[len]) - LANE);
  return a.cy === b.cy
    ? { ends: [i, j], x: a.x + a.w, y: slot('y', 'h'), w: b.x - a.x - a.w, h: LANE }
    : { ends: [i, j], x: slot('x', 'w'), y: a.y + a.h, w: LANE, h: b.y - a.y - a.h };
}
