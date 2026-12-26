// npm run sim:coop -- 15   → tingkat kemenangan bot untuk beberapa susunan regu.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { playCoop } from './bot.mjs';

const CREWS = [['pendekar', 'dukun'], ['pemburu', 'pawang'], ['pendekar', 'dukun', 'pemburu'], ['pendekar', 'dukun', 'pemburu', 'pawang']];
if (isMainThread) {
  const runs = Number(process.argv[2]) || 12;
  for (const crew of CREWS) new Worker(new URL(import.meta.url), { workerData: { crew, runs } }).on('message', (t) => console.log(t));
} else {
  const { crew, runs } = workerData, depths = {}, by = {};
  let wins = 0, stuck = 0, turns = 0;
  for (let i = 0; i < runs; i++) {
    const g = playCoop(crew, `regu-${i}`);
    turns += g.turn;
    if (!g.over) { stuck++; continue; }
    if (g.over.win) { wins++; continue; }
    depths[g.depth] = (depths[g.depth] || 0) + 1;
    by[g.over.by] = (by[g.over.by] || 0) + 1;
  }
  parentPort.postMessage(`${crew.join('+')}: menang ${Math.round((wins / runs) * 100)}%  macet ${stuck}  giliran ${Math.round(turns / runs)}  gugur ${JSON.stringify(depths)} ${JSON.stringify(by)}`);
}
