// npm run sim -- 150   → tingkat kemenangan bot dan lantai tempat ia gugur.
// Tiap kelas berjalan di worker sendiri. Opsi kedua mengalikan serangan & nyawa musuh.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { CLASSES, MONSTERS } from '../src/data.js';
import { play } from './bot.mjs';

if (isMainThread) {
  const runs = Number(process.argv[2]) || 100, scale = Number(process.argv[3]) || 1;
  for (const cls of Object.keys(CLASSES)) {
    new Worker(new URL(import.meta.url), { workerData: { cls, runs, scale } }).on('message', (text) => console.log(text));
  }
} else {
  const { cls, runs, scale } = workerData;
  for (const m of Object.values(MONSTERS)) { m.atk = Math.round(m.atk * scale); m.hp = Math.round(m.hp * scale); }
  const depths = {}, by = {};
  let wins = 0, stuck = 0, turns = 0, level = 0;
  for (let i = 0; i < runs; i++) {
    const { g } = play({ cls, seed: `sim-${i}` }, { maxSteps: 6000 });
    turns += g.turn; level += g.p.level;
    if (!g.over) { stuck++; continue; }
    if (g.over.win) { wins++; continue; }
    depths[g.depth] = (depths[g.depth] || 0) + 1;
    by[g.over.by] = (by[g.over.by] || 0) + 1;
  }
  parentPort.postMessage(`${CLASSES[cls].name.padEnd(9)} menang ${(wins / runs * 100).toFixed(0)}%  macet ${stuck}  giliran ${Math.round(turns / runs)}  level ${(level / runs).toFixed(1)}
  gugur per lantai ${JSON.stringify(depths)}
  pembunuh ${JSON.stringify(by)}`);
}
