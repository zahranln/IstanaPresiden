// npm run sim -- 150   → tingkat kemenangan bot dan lantai tempat ia gugur.
// npm run sim -- 30 1 dasar   → lanjut ke Goa Tanpa Dasar setelah menang.
// Tiap kelas berjalan di worker sendiri. Opsi kedua mengalikan serangan & nyawa musuh.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { CLASSES, MONSTERS } from '../src/data.js';
import { play } from './bot.mjs';

if (isMainThread) {
  const runs = Number(process.argv[2]) || 100, scale = Number(process.argv[3]) || 1, endless = process.argv[4] === 'dasar';
  for (const cls of Object.keys(CLASSES)) {
    new Worker(new URL(import.meta.url), { workerData: { cls, runs, scale, endless } }).on('message', (text) => console.log(text));
  }
} else {
  const { cls, runs, scale, endless } = workerData;
  for (const m of Object.values(MONSTERS)) { m.atk = Math.round(m.atk * scale); m.hp = Math.round(m.hp * scale); }
  const depths = {}, by = {};
  let wins = 0, stuck = 0, turns = 0, level = 0;
  for (let i = 0; i < runs; i++) {
    const { g } = play({ cls, seed: `sim-${i}` }, { maxSteps: 6000, endless });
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
