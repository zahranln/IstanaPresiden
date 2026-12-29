// Satu ruang main bareng: daftar pemain, ronde, dan siapa yang sedang ditunggu.
// Tidak tahu apa-apa soal HTTP, jadi bisa dites langsung (test/room.test.mjs).
import { randomUUID } from 'node:crypto';
import { CHAT_MAX, CLASSES, JAB, SIGNALS } from '../src/data.js';
import { chat, delve, heroAct, jabs, knockOut, landJabs, living, newGame, seenMonsters, worldTurn } from '../src/game.js';

export const MAX_PLAYERS = 4;
export const PACE = {
  calm: 110, // tidak ada musuh: dunia langsung ikut bergerak
  fight: 10_000, // batas menunggu jagoan yang sedang berhadapan dengan musuh
  jab: JAB.ms + 150, // aba-aba sabetan, ditambah kelonggaran jaringan
  perk: 25_000, // sedang memilih ilmu
  idle: 1_500, // sudah dua kali kehabisan waktu
  say: 1_000, // jeda antarpesan dari satu orang
  away: 60_000, // terputus selama ini berarti pingsan
  empty: 600_000, // ruang tanpa siapa pun ditutup
};

/** Satu baris tanpa karakter aneh. Dipotong per huruf utuh supaya emoji tidak terbelah. */
const clean = (text, max) => [...String(text ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, max).join('');

export class Room {
  constructor({ pace = PACE, seed = () => randomUUID() } = {}) {
    this.pace = pace;
    this.seed = seed;
    this.players = []; // { token, id, name, cls, send, online, awaySince, misses }
    this.g = null;
    this.acted = new Set();
    this.roundAt = 0;
    this.seq = 0;
    this.timer = null;
    this.awayTimer = null;
    this.jabTimer = null;
  }

  // ---------------------------------------------------------- keluar masuk

  summary() {
    return {
      phase: this.g ? 'play' : 'lobby',
      full: this.players.length >= MAX_PLAYERS,
      players: this.players.map(({ id, name, cls, online }) => ({ id, name, cls, online })),
    };
  }

  /** Gabung di lobi, atau ambil alih jagoan yang pemainnya terputus (`seat`). */
  join({ name, cls, seat }) {
    if (this.g) {
      const p = this.players.find((q) => q.id === seat && !q.online);
      if (!p) return { error: 'Permainan sedang berjalan. Tunggu ronde berikutnya.' };
      p.token = randomUUID();
      return { token: p.token };
    }
    if (!Object.hasOwn(CLASSES, cls)) return { error: 'Jagoan tidak dikenal.' };
    if (this.players.length >= MAX_PLAYERS) return { error: 'Ruang sudah penuh.' };
    const base = clean(name, 12) || CLASSES[cls].name;
    let label = base;
    for (let n = 2; this.players.some((p) => p.name === label); n++) label = `${base.slice(0, 10)} ${n}`;
    const p = { token: randomUUID(), id: this.freeId(), name: label, cls, send: null, online: false, awaySince: Date.now(), misses: 0 };
    this.players.push(p);
    this.broadcast();
    return { token: p.token };
  }

  // Nomor jagoan harus sama dengan urutannya di g.heroes: 0, -1, -2, -3.
  freeId() {
    for (let i = 0; ; i++) if (!this.players.some((p) => p.id === 0 - i)) return 0 - i;
  }

  find(token) { return this.players.find((p) => p.token === token); }

  connect(token, send) {
    const p = this.find(token);
    if (!p) return false;
    p.send = send;
    p.online = true;
    p.misses = 0;
    this.broadcast();
    this.watchAway();
    return true;
  }

  disconnect(token, send) {
    const p = this.find(token);
    if (!p || p.send !== send) return; // sudah tersambung lagi lewat jalur baru
    p.send = null;
    p.online = false;
    p.awaySince = Date.now();
    this.broadcast();
    this.watchAway();
    this.settle();
  }

  leave(token) {
    const p = this.find(token);
    if (!p) return;
    p.send = null;
    p.online = false;
    if (this.g) {
      knockOut(this.g, p.id, 'pulang duluan');
      p.awaySince = 0;
      if (this.players.every((q) => !q.online)) return this.close();
      this.broadcast(this.g.events);
      return this.settle();
    }
    this.players = this.players.filter((q) => q !== p);
    this.broadcast();
  }

  close() {
    clearTimeout(this.timer); clearTimeout(this.awayTimer); clearTimeout(this.jabTimer);
    this.timer = this.awayTimer = null;
    this.g = null;
    this.players = [];
    this.acted.clear();
  }

  /** Pemain yang terputus terlalu lama pingsan, asalkan masih ada yang bermain. */
  watchAway() {
    clearTimeout(this.awayTimer);
    this.awayTimer = null;
    const gone = this.players.filter((p) => !p.online);
    if (!gone.length) return;
    if (gone.length === this.players.length) {
      this.awayTimer = setTimeout(() => this.close(), this.pace.empty);
      return;
    }
    const late = gone.filter((p) => Date.now() - p.awaySince >= this.pace.away);
    if (!this.g) {
      if (late.length) { this.players = this.players.filter((p) => !late.includes(p)); this.broadcast(); }
    } else {
      for (const p of late) {
        if (this.g.over || this.g.heroes.find((h) => h.id === p.id).down) continue;
        knockOut(this.g, p.id, 'terputus dari jaringan');
        this.broadcast(this.g.events);
      }
      this.settle();
    }
    const next = this.players.filter((p) => !p.online && !late.includes(p)).map((p) => p.awaySince + this.pace.away - Date.now());
    if (next.length) this.awayTimer = setTimeout(() => this.watchAway(), Math.max(20, Math.min(...next)));
  }

  get host() { return this.players.find((p) => p.online) || null; }

  // ---------------------------------------------------------- permintaan pemain

  /** Kembalikan { ok, busy? } atau { error }. */
  handle(token, msg) {
    const p = this.find(token);
    if (!p) return { error: 'Kamu belum bergabung.' };
    const isHost = p === this.host;
    if (msg.type === 'leave') { this.leave(token); return { ok: true }; }
    if (msg.type === 'class' && !this.g && Object.hasOwn(CLASSES, msg.cls)) { p.cls = msg.cls; this.broadcast(); return { ok: true }; }
    if (msg.type === 'start' && isHost && !this.g && this.players.filter((q) => q.online).length > 1) { this.start(); return { ok: true }; }
    if (msg.type === 'lobby' && isHost && this.g?.over) {
      this.g = null;
      this.players = this.players.filter((q) => q.online);
      this.players.forEach((q, i) => { q.id = 0 - i; });
      this.broadcast();
      return { ok: true };
    }
    if (msg.type === 'delve' && isHost && this.g?.over?.win) {
      delve(this.g);
      this.newRound();
      this.broadcast([{ t: 'floor' }]);
      return { ok: true };
    }
    if (msg.type === 'say' && this.g && !this.g.over) {
      const text = Object.hasOwn(SIGNALS, msg.k ?? '') ? SIGNALS[msg.k] : clean(msg.text, CHAT_MAX);
      if (!text) return { error: 'Pesannya kosong.' };
      if (Date.now() - (p.saidAt || 0) < this.pace.say) return { error: 'Tunggu sebentar sebelum mengirim lagi.' };
      p.saidAt = Date.now();
      chat(this.g, p.id, text);
      this.broadcast(this.g.events);
      return { ok: true };
    }
    if (msg.type === 'act' && this.g && msg.action && typeof msg.action === 'object') return this.act(p, msg.action);
    return { error: 'Permintaan ditolak.' };
  }

  start() {
    this.players = this.players.filter((p) => p.online);
    this.players.forEach((p, i) => { p.id = 0 - i; p.misses = 0; });
    this.g = newGame({ seed: this.seed(), crew: this.players.map(({ cls, name }) => ({ cls, name })) });
    this.newRound();
    this.broadcast([{ t: 'floor' }]);
  }

  act(p, action) {
    if (this.g.over) return { ok: false };
    const free = action.type === 'perk' || action.type === 'buy';
    if (this.acted.has(p.id) && !free) return { ok: false, busy: true };
    p.misses = 0;
    const { depth } = this.g, clean = cleanAction(action);
    if (!clean) return { error: 'Aksi tidak dikenal.' };
    const spent = heroAct(this.g, p.id, clean);
    const events = this.g.events;
    if (this.g.depth !== depth || this.g.over) this.newRound();
    else if (spent) {
      if (!this.acted.size) this.roundAt = Date.now();
      this.acted.add(p.id);
    }
    const moved = this.g.depth !== depth;
    // Ronde yang langsung selesai cukup dikirim sekali, bersama gerakan musuhnya.
    if (!this.settle(events)) this.broadcast(events);
    // Lantai baru dan pertolongan membangunkan semua orang, termasuk jagoan yang pemainnya sudah pergi.
    if (moved || events.some((e) => e.t === 'rescue')) this.watchAway();
    return { ok: spent || free, seq: this.seq };
  }

  // ---------------------------------------------------------- ronde

  newRound() {
    clearTimeout(this.timer);
    this.timer = null;
    clearTimeout(this.jabTimer);
    this.acted.clear();
  }

  /** Jagoan yang belum beraksi, dibagi: yang harus ditunggu dan yang boleh dilewati. */
  waiting() {
    const { g } = this, me = g.p, fighting = [], calm = [];
    for (const h of living(g)) {
      const p = this.players.find((q) => q.id === h.id);
      if (this.acted.has(h.id) || !p?.online) continue;
      g.p = h;
      (seenMonsters(g).some((m) => m.awake && !m.loot) ? fighting : calm).push(p);
    }
    g.p = me;
    return { fighting, calm };
  }

  limit(fighting) {
    if (!fighting.length) return this.pace.calm;
    return Math.max(...fighting.map((p) => {
      if (p.misses >= 2) return this.pace.idle;
      return this.g.heroes.find((h) => h.id === p.id).perks ? this.pace.perk : this.pace.fight;
    }));
  }

  /** Akhiri ronde kalau sudah waktunya. Kembalikan true kalau ronde baru saja berakhir. */
  settle(events = []) {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.g || this.g.over || !this.acted.size) return false;
    const { fighting, calm } = this.waiting();
    const left = this.roundAt + this.limit(fighting) - Date.now();
    if (fighting.length + calm.length === 0) { this.tick(events); return true; }
    if (left <= 0) {
      for (const p of fighting) p.misses++;
      this.tick(events);
      return true;
    }
    this.timer = setTimeout(() => this.settle(), left);
    return false;
  }

  tick(events) {
    this.newRound();
    worldTurn(this.g);
    if (jabs(this.g).length) this.jabTimer = setTimeout(() => {
      if (!this.g || this.g.over) return;
      landJabs(this.g);
      this.broadcast(this.g.events);
      this.settle();
    }, this.pace.jab);
    this.broadcast([...events, ...this.g.events]);
  }

  // ---------------------------------------------------------- siaran

  broadcast(events = []) {
    const { g } = this;
    let wait = null;
    if (g && !g.over && this.acted.size) {
      const { fighting } = this.waiting();
      if (fighting.length) wait = { ids: fighting.map((p) => p.id), ms: Math.max(0, this.roundAt + this.limit(fighting) - Date.now()) };
    }
    const shared = {
      ...this.summary(), seq: ++this.seq, host: this.host?.id ?? null, acted: [...this.acted], wait,
      game: g && { ...g, p: undefined, events },
    };
    const text = JSON.stringify(shared);
    // `me` disisipkan per pemain supaya state besar cukup diubah jadi teks sekali.
    for (const p of this.players) p.send?.(`{"me":${p.id},${text.slice(1)}`);
  }
}

/** Ambil hanya kolom yang dikenal, dengan tipe yang benar. */
function cleanAction(a) {
  const out = { type: String(a.type) };
  for (const k of ['dx', 'dy', 'x', 'y', 'i']) if (a[k] !== undefined) { if (!Number.isInteger(a[k])) return null; out[k] = a[k]; }
  if (a.k !== undefined) { if (typeof a.k !== 'string') return null; out.k = a.k; }
  if (out.type === 'move' && (out.dx === undefined || out.dy === undefined)) return null;
  if (['use', 'drop', 'buy'].includes(out.type) && !(out.i >= 0)) return null;
  return out;
}
