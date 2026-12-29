import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.mjs';
import { createGameServer } from '../server/index.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAST = { calm: 15, fight: 80, perk: 120, idle: 20, say: 40, jab: 30, away: 60, empty: 60_000 };

function crew(n, pace = FAST) {
  const room = new Room({ pace, seed: () => 'ruang' });
  const players = Array.from({ length: n }, (_, i) => {
    const { token } = room.join({ name: `P${i}`, cls: 'pendekar' });
    const p = { token, got: [], get last() { return this.got.at(-1); } };
    p.send = (text) => p.got.push(JSON.parse(text));
    room.connect(token, p.send);
    return p;
  });
  return { room, players, act: (p, action) => room.handle(p.token, { type: 'act', action }) };
}
/** Tidurkan semua siluman jauh dari regu, kecuali satu yang terjaga di sebelah jagoan `id`. */
function scene(room, id = null) {
  room.g.monsters = [];
  if (id === null) return;
  const h = room.g.heroes.find((q) => q.id === id);
  room.g.monsters.push({ id: 999, k: 'pocong', x: h.x, y: h.y - 1, hp: 500, maxhp: 500, awake: true, energy: -1e6, lost: 0, stun: 0, pow: 1 });
}

test('lobi: nama dirapikan, jagoan diperiksa, dan hanya empat orang', () => {
  const room = new Room();
  assert.ok(room.join({ name: 'x', cls: '__proto__' }).error);
  room.join({ name: '  Budi\n\u0000 Santoso Panjang  ', cls: 'dukun' });
  room.join({ name: 'Ani', cls: 'dukun' }); room.join({ name: 'Ani', cls: 'dukun' }); room.join({ cls: 'pawang' });
  assert.deepEqual(room.players.map((p) => p.name), ['Budi Santoso', 'Ani', 'Ani 2', 'Pawang']);
  assert.ok(room.join({ name: 'E', cls: 'dukun' }).error);
  room.close();
});

test('hanya tuan rumah yang bisa memulai, dan butuh dua orang', () => {
  const { room, players: [a, b] } = crew(2);
  assert.ok(room.handle(b.token, { type: 'start' }).error);
  assert.ok(room.handle('palsu', { type: 'start' }).error);
  assert.equal(room.handle(a.token, { type: 'start' }).ok, true);
  assert.deepEqual([a.last.me, b.last.me], [0, -1]);
  assert.equal(b.last.game.heroes.length, 2);
  assert.equal(b.last.game.p, undefined);
  room.close();
  const alone = crew(1);
  assert.ok(alone.room.handle(alone.players[0].token, { type: 'start' }).error);
  alone.room.close();
});

test('ronde selesai begitu semua beraksi, dan satu orang hanya beraksi sekali', () => {
  const { room, players: [a, b], act } = crew(2);
  room.handle(a.token, { type: 'start' });
  scene(room, -1);
  const { turn } = room.g;
  assert.equal(act(a, { type: 'wait' }).ok, true);
  assert.equal(act(a, { type: 'wait' }).busy, true);
  assert.equal(room.g.turn, turn);
  act(b, { type: 'wait' });
  assert.equal(room.g.turn, turn + 1);
  assert.deepEqual(a.last.acted, []);
  room.close();
});

test('jagoan yang diam tidak menahan regu: cepat saat tenang, ada batas saat bertarung', async () => {
  const { room, players: [a], act } = crew(2);
  room.handle(a.token, { type: 'start' });
  scene(room);
  const { turn } = room.g;
  act(a, { type: 'wait' });
  await sleep(50);
  assert.equal(room.g.turn, turn + 1, 'tenang');
  scene(room, -1);
  act(a, { type: 'wait' });
  assert.deepEqual(a.last.wait.ids, [-1]);
  await sleep(35);
  assert.equal(room.g.turn, turn + 1, 'masih ditunggu');
  await sleep(90);
  assert.equal(room.g.turn, turn + 2, 'waktu habis');
  room.close();
});

test('terputus: tidak ditunggu, pingsan setelah lama, dan jagoannya bisa diambil alih', async () => {
  const { room, players: [a, b], act } = crew(2);
  room.handle(a.token, { type: 'start' });
  scene(room);
  room.disconnect(b.token, b.send);
  const { turn } = room.g;
  act(a, { type: 'wait' });
  assert.equal(room.g.turn, turn + 1);
  assert.ok(!room.g.heroes[1].down);
  await sleep(100);
  assert.ok(room.g.heroes[1].down);
  assert.ok(room.join({ seat: 0, cls: 'dukun' }).error, 'kursi yang masih dipakai');
  const back = room.join({ seat: -1, cls: 'dukun' });
  assert.ok(back.token && back.token !== b.token);
  assert.equal(room.connect(b.token, b.send), false, 'tiket lama hangus');
  assert.equal(room.connect(back.token, b.send), true);
  room.close();
});

test('tuan rumah pergi: yang berikutnya jadi tuan rumah; semua pergi: ruang tutup', () => {
  const { room, players: [a, b] } = crew(2);
  room.handle(a.token, { type: 'start' });
  room.handle(a.token, { type: 'leave' });
  assert.equal(b.last.host, -1);
  assert.ok(room.g.heroes[0].down && !room.g.over);
  room.handle(b.token, { type: 'leave' });
  assert.equal(room.g, null);
  assert.equal(room.players.length, 0);
});

test('chat sampai ke semua, tanpa memakan giliran, dan tidak bisa membanjiri', async () => {
  const { room, players: [a, b] } = crew(2);
  const say = (k) => room.handle(b.token, { type: 'say', k });
  assert.ok(say('siap').error, 'belum bermain');
  room.handle(a.token, { type: 'start' });
  const { turn } = room.g;
  room.g.heroes[1].down = true;
  assert.ok(say('constructor').error);
  for (const text of ['', ' \n\u200b ', null, undefined]) assert.ok(room.handle(b.token, { type: 'say', text }).error);
  assert.equal(say('tolong').ok, true, 'yang pingsan boleh');
  assert.deepEqual(a.last.game.events, [{ t: 'say', id: -1, text: 'Tolong!' }]);
  assert.equal(a.last.game.log.at(-1).text, 'P1: Tolong!');
  assert.ok(say('sini').error, 'terlalu cepat');
  await sleep(50);
  assert.equal(room.handle(b.token, { type: 'say', text: ` <b>hai</b>\n${'😎'.repeat(99)}` }).ok, true);
  assert.equal(a.last.game.events[0].text, `<b>hai</b> ${'😎'.repeat(49)}`);
  assert.deepEqual([room.g.turn, room.acted.size], [turn, 0]);
  assert.deepEqual(a.last.game.chat.map((m) => m.id), [-1, -1]);
  for (let i = 0; i < 30; i++) { room.players[0].saidAt = 0; room.handle(a.token, { type: 'say', text: `${i}` }); }
  assert.deepEqual([a.last.game.chat.length, a.last.game.chat.at(-1).text], [20, '29']);
  room.close();
});

test('aksi ngawur ditolak tanpa mengubah permainan', () => {
  const { room, players: [a], act } = crew(2);
  room.handle(a.token, { type: 'start' });
  scene(room);
  const before = JSON.stringify({ ...room.g, events: 0 });
  for (const action of [null, 7, {}, { type: 'constructor' }, { type: 'move' }, { type: 'move', dx: 9, dy: 0 }, { type: 'move', dx: 0.5, dy: 0 }, { type: 'move', dx: 0, dy: 0 }, { type: 'use', i: 99 }, { type: 'use', i: -1 }, { type: 'use' }, { type: 'drop', i: 'length' }, { type: 'buy', i: 0 }, { type: 'offer', k: 'constructor' }, { type: 'perk', k: 'x' }, { type: 'ability', x: 1e9, y: -4 }]) {
    const out = room.handle(a.token, { type: 'act', action });
    if (action?.type !== 'ability') assert.ok(!out.ok || action.type === 'buy' || action.type === 'perk', JSON.stringify(action));
    if (action?.type === 'ability') continue;
    assert.equal(JSON.stringify({ ...room.g, events: 0, log: 0 }), JSON.stringify({ ...JSON.parse(before), log: 0 }), JSON.stringify(action));
  }
  act(a, { type: 'wait' });
  room.close();
});

test('server: berkas game saja yang terbuka, dan dua pemain bisa bermain lewat HTTP', async () => {
  const room = new Room({ pace: FAST }), server = createGameServer(room);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, type = 'application/json') => fetch(base + path, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });
  try {
    for (const [path, code] of [['/', 200], ['/src/main.js', 200], ['/package.json', 404], ['/.git/config', 404], ['/server/room.mjs', 404], ['/src/..%2fpackage.json', 404], ['/%2e%2e/%2e%2e/etc/passwd', 404], ['/%', 404]]) {
      assert.equal((await fetch(base + path)).status, code, path);
    }
    assert.equal((await post('/api/join', { cls: 'dukun' }, 'text/plain')).status, 405);
    assert.equal((await post('/api/join', { cls: 'x'.repeat(5000) })).status, 404);
    assert.equal((await fetch(`${base}/api/events?token=palsu`)).status, 403);

    const stop = new AbortController(), players = [];
    for (const name of ['A', 'B']) {
      const { token } = await (await post('/api/join', { name, cls: 'pendekar' })).json();
      const p = { token, last: null };
      players.push(p);
      const res = await fetch(`${base}/api/events?token=${token}`, { signal: stop.signal });
      (async () => {
        let text = '';
        for await (const chunk of res.body) {
          text += Buffer.from(chunk).toString();
          const parts = text.split('\n\n');
          text = parts.pop();
          for (const s of parts) if (s.startsWith('data: ')) p.last = JSON.parse(s.slice(6));
        }
      })().catch(() => {});
    }
    await sleep(50);
    assert.equal((await post('/api/do', { token: players[0].token, type: 'start' })).status, 200);
    await sleep(50);
    assert.deepEqual(players.map((p) => p.last.me), [0, -1]);
    const { turn } = players[1].last.game;
    const out = await (await post('/api/do', { token: players[0].token, type: 'act', action: { type: 'wait' } })).json();
    assert.ok(out.ok && out.seq > 0);
    await sleep(60);
    assert.equal(players[1].last.game.turn, turn + 1);
    stop.abort();
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    room.close();
  }
});

test('sabetan jatuh sendiri saat waktunya habis, tanpa menunggu pemain', async () => {
  const { room, players: [a, b], act } = crew(2, { ...FAST, fight: 5000 });
  room.handle(a.token, { type: 'start' });
  const [h0, h1] = room.g.heroes;
  Object.assign(h0, { hp: 90, maxhp: 90, dodge: 0 });
  scene(room, 0);
  const [m] = room.g.monsters;
  // Sisi yang tidak ditempati teman.
  m.y = h0.y * 2 - h1.y; m.x = h0.x * 2 - h1.x;
  for (let i = 0; i < 60 && m.windup !== 'sabet'; i++) {
    Object.assign(m, { windup: null, aim: null, rest: false, energy: 0 });
    act(a, { type: 'wait' }); act(b, { type: 'wait' });
  }
  assert.equal(m.windup, 'sabet');
  const target = [h0, h1].find((h) => m.aim[0][0] === h.x && m.aim[0][1] === h.y), { hp } = target, { turn } = room.g;
  await sleep(80);
  assert.equal(m.windup, null);
  assert.ok(target.hp < hp);
  assert.equal(room.g.turn, turn);
  room.close();
});
