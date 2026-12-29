import { ELITES, MONSTERS, floorInfo } from './data.js';
import { H, T, W, at } from './map.js';
import { living, team, visible } from './game.js';
import { sprite } from './sprites.js';
import { STEP_MS } from './stride.js';

const A = 12; // piksel seni per petak
const THEMES = {
  batu: { floor: ['#33433f', '#3a4b46', '#2d3b38'], face: ['#6d7f74', '#56675f', '#3e4c47'], top: '#1b2624', edge: '#8ea091' },
  akar: { floor: ['#3f3a2a', '#474230', '#373224'], face: ['#7d6844', '#665335', '#4a3b26'], top: '#221c12', edge: '#a08a5c' },
  air: { floor: ['#2c4350', '#334c59', '#273b47'], face: ['#5f8590', '#4a6c78', '#355059'], top: '#14232b', edge: '#86adb3' },
  kubur: { floor: ['#40383f', '#494047', '#383138'], face: ['#83757b', '#695d64', '#4b4248'], top: '#211b20', edge: '#a89a9c' },
  tahta: { floor: ['#4a2c28', '#54332e', '#402522'], face: ['#a0523c', '#7e3e30', '#562a23'], top: '#241210', edge: '#cf7a55' },
};
const noise = (x, y, s = 0) => { let n = Math.imul(x * 374761 + y * 668265 + s * 9187, 1274126177); n ^= n >>> 13; return ((Math.imul(n, 1103515245) >>> 8) & 1023) / 1023; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Warna tiap anggota regu, urut nomor jagoan. */
export const CREW = ['#f4ead2', '#7fd1e0', '#f2bd42', '#e79ac4'];
const crewColor = (h) => CREW[-(h.id || 0)];

// Di co-op semua orang berbagi penglihatan. Keadaan dari server selalu objek baru, jadi aman diingat per objek.
const shared = new WeakMap();
function sight(g) {
  if (!g.heroes) return visible(g);
  if (!shared.has(g)) {
    const me = g.p, all = new Set();
    for (const h of [me, ...living(g)]) { g.p = h; for (const i of visible(g)) all.add(i); }
    g.p = me;
    shared.set(g, all);
  }
  return shared.get(g);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.fx = [];
    this.pos = new Map(); // id → posisi yang sedang dianimasikan
    this.cam = null;
    this.me = null; // posisi halus jagoan sendiri, diisi main.js lewat stride()
    this.shake = 0;
    this.floor = document.createElement('canvas');
    this.floor.width = W * A; this.floor.height = H * A;
    this.floorKey = '';
    this.hover = null;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.dpr = dpr;
    // 11 petak di layar sempit, sampai 21 petak di layar lebar.
    this.s = Math.max(2, Math.round(Math.min(w / (this.canvas.clientWidth < 600 ? 11 : 19), h / 12) / A));
  }

  reset() { this.me = null; this.pos.clear(); this.cam = null; this.fx = []; }

  /** Ubah koordinat layar (px CSS) jadi petak. */
  pick(px, py) {
    const u = A * this.s;
    return [Math.floor((px * this.dpr - this.ox) / u), Math.floor((py * this.dpr - this.oy) / u)];
  }

  push(events, now) {
    for (const e of events) {
      const text = { hit: `${e.n}`, ouch: `-${e.n}`, bitten: `-${e.n}`, heal: `+${e.n}`, miss: 'luput', alert: '!' }[e.t];
      if (text) this.fx.push({ k: 'text', x: e.x, y: e.y, text, at: now, dur: 750, big: e.crit, color: { hit: e.crit ? '#ffd45e' : '#fff4dc', ouch: '#ff6a52', bitten: '#ffab5e', heal: '#9be36b', miss: '#b5e8e0', alert: '#ffd45e' }[e.t] });
      if (e.t === 'hit' || e.t === 'ouch' || e.t === 'die' || e.t === 'bitten') this.burst(e.x, e.y, e.t === 'die' ? 16 : 6, e.t === 'ouch' ? '#de4a32' : '#f4ead2', now);
      if (e.t === 'die') this.fx.push({ k: 'ghost', x: e.x, y: e.y, name: e.k, at: now, dur: 380 });
      if (e.t === 'say') {
        // Hanya pesan terbaru tiap orang; yang panjang tampil lebih lama.
        this.fx = this.fx.filter((f) => f.k !== 'say' || f.id !== e.id);
        this.fx.push({ k: 'say', id: e.id, lines: e.text.match(/\S{24}|.{1,24}(?:\s|$)/gu).map((l) => l.trim()), at: now, dur: 2500 + e.text.length * 70 });
      }
      if (e.t === 'lunge') this.fx.push({ k: 'lunge', id: e.id, to: e.to, at: now, dur: 150 });
      if (e.t === 'shot') this.fx.push({ k: 'shot', kind: e.k, from: e.from, to: e.to, at: now, dur: 170 });
      if (e.t === 'roll') this.burst(e.x, e.y, 8, '#b9a98a', now);
      if (e.t === 'summon') this.burst(e.x, e.y, 18, '#f2bd42', now);
      if (e.t === 'rescue') this.burst(e.x, e.y, 14, '#9be36b', now);
      if (e.t === 'ultimate') { this.fx.push({ k: 'wave', x: e.x, y: e.y, at: now, dur: 520 }); this.shake = 6; }
      if (e.t === 'spin') this.fx.push({ k: 'spin', x: e.x, y: e.y, at: now, dur: 260 });
      if (e.t === 'slam') { for (const [x, y] of e.cells) this.burst(x, y, 5, e.k === 'bisa' ? '#84c552' : '#cf7a55', now); this.shake = 9; }
      if (e.t === 'ouch') this.shake = Math.max(this.shake, Math.min(7, 2 + e.n / 3));
      if (e.t === 'roar') this.shake = 7;
      if (e.t === 'floor') this.reset();
    }
  }

  burst(x, y, n, color, now) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = 0.4 + Math.random() * 1.1;
      this.fx.push({ k: 'bit', x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, color, at: now, dur: 300 + Math.random() * 250 });
    }
  }

  // ------------------------------------------------------------ latar per lantai

  paintFloor(g) {
    const key = `${g.seed}:${g.depth}`;
    if (key === this.floorKey) return;
    this.floorKey = key;
    const c = this.floor.getContext('2d'), { theme } = floorInfo(g.depth), th = THEMES[theme];
    const dot = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    this.torches = [];
    c.clearRect(0, 0, W * A, H * A);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = g.tiles[at(x, y)], X = x * A, Y = y * A, n = (s) => noise(x, y, s + g.depth * 31);
      if (t === T.WALL) {
        dot(X, Y, A, A, th.top);
        for (let i = 0; i < 3; i++) if (n(i) > 0.5) dot(X + n(i + 9) * 9, Y + n(i + 5) * 9, 2, 1, '#ffffff0c');
        const open = y + 1 < H && g.tiles[at(x, y + 1)] !== T.WALL;
        if (!open) continue;
        dot(X, Y + 2, A, 10, th.face[1]);
        dot(X, Y + 2, A, 1, th.edge);
        for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) {
          const off = r % 2 ? 3 : 0, sx = X + ((q * 6 + off) % A);
          dot(sx, Y + 3 + r * 3, 5, 2, th.face[n(r * 2 + q) > 0.55 ? 0 : 1]);
          dot(sx + 5 > X + 11 ? X + 11 : sx + 5, Y + 3 + r * 3, 1, 3, th.face[2]);
        }
        dot(X, Y + 5, A, 1, th.face[2]); dot(X, Y + 8, A, 1, th.face[2]); dot(X, Y + 11, A, 1, '#0009');
        if (theme === 'akar' && n(3) > 0.45) for (let i = 0; i < 9; i++) dot(X + 3 + Math.round(Math.sin(i * 0.9 + n(4) * 6) * 1.6 + n(6) * 5), Y + 2 + i, 1, 1, i % 3 ? '#8a9a4a' : '#5b6d33');
        if (n(7) > (theme === 'tahta' ? 0.72 : 0.9)) this.torches.push([x, y]);
        continue;
      }
      dot(X, Y, A, A, th.floor[0]);
      for (let i = 0; i < 5; i++) dot(X + ((n(i + 20) * 10) | 0), Y + ((n(i + 30) * 11) | 0), 1 + (n(i + 40) > 0.6 ? 1 : 0), 1, th.floor[n(i + 50) > 0.5 ? 1 : 2]);
      if (n(60) > 0.7) { dot(X + 1, Y + 5, 5, 1, th.floor[2]); dot(X + 5, Y + 6, 1, 4, th.floor[2]); }
      if (y > 0 && g.tiles[at(x, y - 1)] === T.WALL) dot(X, Y, A, 2, '#0005');
      if (t === T.FLOOR && n(61) > 0.965) { dot(X + 3, Y + 7, 5, 1, '#d9ceb4'); dot(X + 2, Y + 6, 1, 1, '#d9ceb4'); dot(X + 8, Y + 8, 1, 1, '#d9ceb4'); dot(X + 6, Y + 4, 2, 2, '#d9ceb4'); }
      if (theme === 'akar' && t === T.FLOOR && n(62) > 0.93) { dot(X + 4, Y + 6, 1, 3, '#e8dcc0'); dot(X + 3, Y + 5, 3, 1, '#d5533b'); dot(X + 7, Y + 7, 1, 2, '#e8dcc0'); dot(X + 7, Y + 6, 2, 1, '#d5533b'); }
      if (theme === 'kubur' && t === T.FLOOR && n(63) > 0.95) { dot(X + 4, Y + 2, 4, 7, '#7e7678'); dot(X + 5, Y + 1, 2, 1, '#7e7678'); dot(X + 4, Y + 9, 5, 1, '#0006'); dot(X + 5, Y + 4, 2, 1, '#4b4248'); }
      if (t === T.WATER) { dot(X, Y, A, A, '#2a6b83'); dot(X + n(64) * 6, Y + 3, 4, 1, '#5fb0bf'); dot(X + n(65) * 7, Y + 8, 3, 1, '#4796a9'); }
      if (t === T.STAIRS) { dot(X, Y, A, A, '#0c0a0d'); for (let i = 0; i < 4; i++) { dot(X + i, Y + i * 3, A - i, 2, ['#d8ccb0', '#a59a83', '#6f675a', '#3f3a36'][i]); } }
      if (t === T.TRAP) { dot(X + 1, Y + 2, 10, 9, '#17110f'); for (const [i, j] of [[2, 4], [5, 3], [8, 4], [3, 7], [7, 7]]) { dot(X + i, Y + j, 1, 3, '#d7b36b'); dot(X + i, Y + j, 1, 1, '#fff0c0'); } }
      if (t === T.DOOR) { dot(X + 1, Y, 10, A, '#2a1810'); dot(X + 2, Y + 1, 8, 11, '#8a5630'); dot(X + 5, Y + 1, 1, 11, '#5d3820'); dot(X + 8, Y + 1, 1, 11, '#5d3820'); dot(X + 2, Y + 3, 8, 1, '#5d3820'); dot(X + 8, Y + 6, 1, 1, '#f2bd42'); }
    }
  }

  // ------------------------------------------------------------ satu bingkai

  draw(g, now) {
    this.resize();
    this.paintFloor(g);
    const { ctx, s } = this, u = A * s, cw = this.canvas.width, ch = this.canvas.height;
    const ease = calm.matches ? 1 : 0.3;
    const stride = calm.matches ? Infinity : Math.min(100, now - (this.drawnAt ?? now)) / STEP_MS;
    this.drawnAt = now;
    // Yang pingsan menonton temannya.
    const mate = g.p.down && living(g)[0], eye = mate || this.me || g.p;
    this.cam ??= { x: eye.x, y: eye.y };
    this.cam.x += (eye.x - this.cam.x) * ease * 0.6;
    this.cam.y += (eye.y - this.cam.y) * ease * 0.6;
    this.shake = calm.matches || this.shake < 0.3 ? 0 : this.shake * 0.86;
    const jolt = () => (Math.random() - 0.5) * this.shake * this.dpr;
    this.ox = Math.round(cw / 2 - (this.cam.x + 0.5) * u + jolt());
    this.oy = Math.round(ch * 0.47 - (this.cam.y + 0.5) * u + jolt());
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a0e0e';
    ctx.fillRect(0, 0, cw, ch);

    const see = sight(g);
    const x0 = Math.max(0, Math.floor(-this.ox / u)), x1 = Math.min(W - 1, Math.floor((cw - this.ox) / u));
    const y0 = Math.max(0, Math.floor(-this.oy / u)), y1 = Math.min(H - 1, Math.floor((ch - this.oy) / u));
    const px = (x) => this.ox + x * u, py = (y) => this.oy + y * u;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.explored[at(x, y)]) ctx.drawImage(this.floor, x * A, y * A, A, A, px(x), py(y), u, u);

    for (const [x, y] of this.torches) if (g.explored[at(x, y)]) this.torch(px(x), py(y), s, now + x * 400);

    // Merah untuk ayunan, kuning untuk sabetan yang jatuh sebentar lagi.
    const red = g.monsters.flatMap((m) => (m.aim || []).map(([x, y]) => [x, y, m.windup === 'sabet']));
    for (const [x, y, quick] of red) {
      ctx.fillStyle = `rgba(${quick ? '242,189,66' : '230,50,35'},${0.42 + Math.sin(now / 90) * 0.14})`;
      ctx.fillRect(px(x) + s, py(y) + s, u - 2 * s, u - 2 * s);
    }
    const put = (name, x, y, { dy = 0, flash = '', alpha = 1, lying = false, leg = 0 } = {}) => {
      const c = sprite(name, flash);
      ctx.globalAlpha = alpha;
      if (lying) {
        ctx.save();
        ctx.translate(Math.round(px(x) + u / 2), Math.round(py(y) + u * 0.62));
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(c, (-c.width * s) / 2, (-c.height * s) / 2, c.width * s, c.height * s);
        ctx.restore();
        ctx.globalAlpha = 1;
        return;
      }
      const X = Math.round(px(x) + (u - c.width * s) / 2), Y = Math.round(py(y) + u - c.height * s + dy * s);
      if (leg) {
        // Dua baris terbawah adalah kaki: satu sisi diangkat sepiksel, badan menutupi pangkalnya. Kolom terakhir senjata.
        const cut = (sx, sy, w, h, up = 0) => ctx.drawImage(c, sx, sy, w, h, X + sx * s, Y + (sy - up) * s, w * s, h * s);
        cut(0, 10, 6, 2, leg === 1 ? 1 : 0);
        cut(6, 10, 5, 2, leg === 2 ? 1 : 0);
        cut(11, 10, 1, 2);
        cut(0, 0, 12, 10);
      } else ctx.drawImage(c, X, Y, c.width * s, c.height * s);
      ctx.globalAlpha = 1;
    };
    const shade = (x, y, w = 8) => { ctx.fillStyle = '#0006'; ctx.fillRect(Math.round(px(x) + (u - w * s) / 2), Math.round(py(y) + u - 2 * s), w * s, 2 * s); };

    for (const i of g.items) if (g.explored[at(i.x, i.y)]) { shade(i.x, i.y, 6); put(i.k, i.x, i.y, { dy: see.has(at(i.x, i.y)) ? -1 + Math.round(Math.sin(now / 350 + i.x)) * 0.5 : 0 }); }
    for (const p of g.props) if (g.explored[at(p.x, p.y)]) put(p.k, p.x, p.y, { alpha: p.used ? 0.45 : 1 });

    // Bayangan ingatan: petak yang pernah dilihat tapi sekarang tidak.
    ctx.fillStyle = 'rgba(8,12,13,.68)';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.explored[at(x, y)] && !see.has(at(x, y))) ctx.fillRect(px(x), py(y), u, u);

    this.fx = this.fx.filter((f) => now - f.at < f.dur);
    const actor = (id, x, y) => {
      const mine = this.me && id === (g.p.id || 0), p = mine ? this.me : this.pos.get(id) || { x, y };
      if (!mine && Math.hypot(p.x - x, p.y - y) > 5) { p.x = x; p.y = y; }
      // Kecepatan rata satu petak per langkah; yang tertinggal lebih jauh mengejar.
      const far = Math.max(Math.abs(x - p.x), Math.abs(y - p.y)), part = far ? Math.min(1, (stride * Math.max(1, far)) / far) : 1;
      if (!mine) {
        p.moving = part < 1;
        p.x += (x - p.x) * part; p.y += (y - p.y) * part;
      }
      this.pos.set(id, p);
      const l = this.fx.find((f) => f.k === 'lunge' && f.id === id);
      if (!l) return [p.x, p.y];
      const k = Math.sin(((now - l.at) / l.dur) * Math.PI) * 0.4;
      return [p.x + (l.to[0] - x) * k, p.y + (l.to[1] - y) * k];
    };
    const crowd = g.monsters.filter((m) => see.has(at(m.x, m.y))).map((m) => ({ m, x: m.x, y: m.y }));
    for (const h of team(g)) {
      crowd.push({ h, x: h.x, y: h.y });
      if (h.ally && see.has(at(h.ally.x, h.ally.y))) crowd.push({ m: { ...h.ally, awake: true }, x: h.ally.x, y: h.ally.y });
    }
    for (const { m, h, x, y } of crowd.sort((a, b) => a.y - b.y)) {
      const [ax, ay] = actor(m ? m.id : h.id || 0, x, y);
      const hitNow = this.fx.some((f) => f.k === 'text' && f.x === x && f.y === y && now - f.at < 90 && /\d/.test(f.text) && f.text[0] !== '+');
      const bob = h?.down ? 0 : !m || m.awake ? Math.round((Math.sin(now / 260 + (m ? m.id : 0)) + 1) / 2) * -0.5 : 0;
      const float = m && ['kunti', 'kuyang'].includes(m.k) ? -2 : 0;
      shade(ax, ay, MONSTERS[m?.k]?.boss ? 14 : 8);
      if (m?.elite) {
        // Pendar satu piksel di sekeliling siluman pilihan.
        const glow = 0.55 + Math.sin(now / 220) * 0.25;
        for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(m.k, ax + i / A, ay, { dy: bob + float - 0.5 + j, flash: ELITES[m.elite].color, alpha: glow });
      }
      const fury = m ? m.k === 'macan' && m.fury > 0 : h.fury > 0;
      if (fury) for (const [i, j] of [[-1, 0], [1, 0], [0, -1]]) put(m ? m.k : h.cls, ax + i / A, ay, { dy: bob - 0.5 + j, flash: '#ffd45e', alpha: 0.6 + Math.sin(now / 90) * 0.3 });
      put(m ? m.k : h.cls, ax, ay, { dy: bob + float - 0.5, flash: hitNow ? '#fff4dc' : '', alpha: h?.hidden ? 0.45 : h && g.over && !g.over.win ? 0.3 : 1, lying: h?.down, leg: h && !calm.matches && this.pos.get(h.id || 0).moving ? 1 + (Math.floor(now / 120) % 2) : 0 });
      if (h && g.heroes) this.badge(h, h === g.p, px(ax), py(ay), u, s, now);
      if (!m) continue;
      const top = py(ay) + u - sprite(m.k).height * s - 3 * s + float * s;
      if (m.hp < m.maxhp) {
        ctx.fillStyle = '#150d12'; ctx.fillRect(px(ax) + s, top, u - 2 * s, 2 * s);
        ctx.fillStyle = m.k === 'macan' ? '#84c552' : '#de4a32'; ctx.fillRect(px(ax) + s, top, Math.max(s, (u - 2 * s) * m.hp / m.maxhp), 2 * s);
      }
      if (!m.awake || m.stun) this.label(m.stun ? '✶' : 'z', px(ax) + u * 0.85, top + 2 * s + Math.sin(now / 300) * s, 5.5 * s, m.stun ? '#ffd45e' : '#b5e8e0');
    }

    // Garis tepi digambar di atas sosok, supaya petak bahaya di bawah kaki tetap terlihat.
    ctx.lineWidth = s;
    for (const [x, y, quick] of red) { ctx.strokeStyle = quick ? '#ffd45e' : '#ff5a3c'; ctx.strokeRect(px(x) + s * 1.5, py(y) + s * 1.5, u - 3 * s, u - 3 * s); }

    const lamp = this.pos.get((mate || g.p).id || 0);
    this.light(px(lamp.x) + u / 2, py(lamp.y) + u / 2, u, now, cw, ch);
    if (this.hover && g.explored[at(...this.hover)]) {
      ctx.strokeStyle = '#f4ead288'; ctx.lineWidth = s;
      ctx.strokeRect(px(this.hover[0]) + s / 2, py(this.hover[1]) + s / 2, u - s, u - s);
    }
    this.effects(now, px, py, u, s, put);
  }

  /** Nama dan sisa nyawa teman seregu, supaya tidak tertukar kalau jagoannya sama. */
  badge(h, mine, x, y, u, s, now) {
    const { ctx } = this, top = y + u - sprite(h.cls).height * s - 3 * s;
    if (h.down) return this.label('Tolong!', x + u / 2, y - 2 * s + Math.sin(now / 200) * s, 7 * s, '#ff9a86');
    if (mine) return;
    ctx.fillStyle = '#150d12'; ctx.fillRect(x + s, top, u - 2 * s, 2 * s);
    ctx.fillStyle = crewColor(h); ctx.fillRect(x + s, top, Math.max(s, ((u - 2 * s) * h.hp) / h.maxhp), 2 * s);
    this.label(h.name, x + u / 2, top - 4 * s, 5.5 * s, crewColor(h));
  }

  torch(x, y, s, now) {
    const { ctx } = this, f = Math.floor(now / 110) % 3;
    ctx.fillStyle = '#45291a'; ctx.fillRect(x + 5 * s, y + 6 * s, 2 * s, 4 * s);
    ctx.fillStyle = '#f08333'; ctx.fillRect(x + (4 + (f === 1)) * s, y + 3 * s, 3 * s, 4 * s);
    ctx.fillStyle = '#ffd45e'; ctx.fillRect(x + 5 * s, y + (3 + (f === 2)) * s, 2 * s, 3 * s);
    const glow = ctx.createRadialGradient(x + 6 * s, y + 5 * s, 0, x + 6 * s, y + 5 * s, 30 * s);
    glow.addColorStop(0, 'rgba(255,150,60,.30)'); glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow; ctx.fillRect(x - 24 * s, y - 25 * s, 60 * s, 60 * s);
  }

  light(x, y, u, now, cw, ch) {
    const { ctx } = this, r = u * (8.4 + (calm.matches ? 0 : Math.sin(now / 170) * 0.08 + Math.sin(now / 71) * 0.05));
    const dark = ctx.createRadialGradient(x, y, 0, x, y, r);
    dark.addColorStop(0, 'rgba(255,175,95,.22)'); dark.addColorStop(0.35, 'rgba(255,150,75,.10)');
    dark.addColorStop(0.6, 'rgba(8,12,13,.04)'); dark.addColorStop(1, 'rgba(8,12,13,.5)');
    ctx.fillStyle = dark; ctx.fillRect(0, 0, cw, ch);
  }

  label(text, x, y, size, color) {
    const { ctx } = this;
    ctx.font = `${Math.round(size * 1.25)}px "Jersey 15", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size / 4; ctx.lineJoin = 'round'; ctx.strokeStyle = '#150d12';
    ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  /** Balon chat di atas avatar, digeser seperlunya supaya tidak terpotong tepi layar atau menutupi balon lain. */
  bubble(lines, id, x, y, s, taken) {
    const { ctx } = this, row = 7.5 * s;
    ctx.font = `${7 * s}px "Jersey 15", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 8 * s, h = lines.length * row + 4 * s;
    const cx = Math.min(Math.max(x, w / 2 + s), this.canvas.width - w / 2 - s);
    const foot = y;
    for (const b of taken) if (Math.abs(b.cx - cx) < (b.w + w) / 2 + 3 * s && y > b.top && y - h < b.y) y = b.top - 4 * s;
    taken.push({ cx, w, y, top: y - h });
    ctx.fillStyle = CREW[-id]; ctx.fillRect(cx - w / 2 - s, y - h - s, w + 2 * s, h + 2 * s);
    if (y === foot) ctx.fillRect(x - s, y + s, 2 * s, 2 * s);
    ctx.fillStyle = '#150d12'; ctx.fillRect(cx - w / 2, y - h, w, h);
    ctx.fillStyle = '#fff4dc';
    lines.forEach((l, i) => ctx.fillText(l, cx, y - h + 2 * s + (i + 0.5) * row));
  }

  effects(now, px, py, u, s, put) {
    const { ctx } = this, taken = [];
    for (const f of this.fx) {
      const t = (now - f.at) / f.dur;
      const who = f.k === 'say' && this.pos.get(f.id);
      if (who) this.bubble(f.lines, f.id, px(who.x) + u / 2, py(who.y) - 14 * s, s, taken);
      if (f.k === 'text') this.label(f.text, px(f.x) + u / 2, py(f.y) - t * u * 0.6, (f.big ? 9 : 7) * s, f.color);
      if (f.k === 'ghost') put(f.name, f.x, f.y - t * 0.4, { flash: '#f4ead2', alpha: 1 - t });
      if (f.k === 'bit') { ctx.globalAlpha = 1 - t; ctx.fillStyle = f.color; ctx.fillRect(px(f.x + f.vx * t), py(f.y + f.vy * t + t * t * 0.6), 1.5 * s, 1.5 * s); ctx.globalAlpha = 1; }
      if (f.k === 'spin') {
        ctx.strokeStyle = `rgba(244,234,210,${1 - t})`; ctx.lineWidth = 3 * s; ctx.beginPath();
        ctx.arc(px(f.x) + u / 2, py(f.y) + u / 2, u * 1.15, t * 9, t * 9 + 3.6); ctx.stroke();
      }
      if (f.k === 'wave') {
        ctx.strokeStyle = `rgba(255,213,94,${0.9 * (1 - t)})`; ctx.lineWidth = (5 - 4 * t) * s; ctx.beginPath();
        ctx.arc(px(f.x) + u / 2, py(f.y) + u / 2, u * (0.4 + t * 6), 0, 7); ctx.stroke();
      }
      if (f.k === 'shot') {
        const x = px(f.from[0] + (f.to[0] - f.from[0]) * t) + u / 2, y = py(f.from[1] + (f.to[1] - f.from[1]) * t) + u / 2;
        if (f.kind === 'arrow') {
          const a = Math.atan2(f.to[1] - f.from[1], f.to[0] - f.from[0]);
          ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = 1.5 * s; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * 9 * s, y - Math.sin(a) * 9 * s); ctx.stroke();
        } else {
          const r = f.kind === 'fire' ? 5 : 3;
          ctx.fillStyle = '#de4a32'; ctx.fillRect(x - r * s, y - r * s, r * 2 * s, r * 2 * s);
          ctx.fillStyle = '#ffd45e'; ctx.fillRect(x - r * s / 2, y - r * s / 2, r * s, r * s);
        }
      }
    }
  }

  minimap(canvas, g) {
    const c = canvas.getContext('2d'), see = sight(g), k = 3;
    canvas.width = W * k; canvas.height = H * k;
    const dot = (x, y, col) => { c.fillStyle = col; c.fillRect(x * k, y * k, k, k); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!g.explored[at(x, y)]) continue;
      const t = g.tiles[at(x, y)];
      if (t !== T.WALL) dot(x, y, t === T.STAIRS ? '#f4ead2' : t === T.DOOR ? '#a96c47' : see.has(at(x, y)) ? '#6d8a80' : '#3d504b');
    }
    for (const i of [...g.items, ...g.props]) if (g.explored[at(i.x, i.y)]) dot(i.x, i.y, i.k === 'mbok' ? '#d58aa6' : i.k === 'sesajen' ? '#b08ac0' : i.k === 'warga' ? '#9be36b' : '#f2bd42');
    for (const m of g.monsters) if (see.has(at(m.x, m.y))) dot(m.x, m.y, '#de4a32');
    for (const h of team(g)) if (h.ally) dot(h.ally.x, h.ally.y, '#84c552');
    for (const h of team(g)) {
      if (h === g.p) continue;
      c.fillStyle = h.down ? '#ff5a3c' : crewColor(h);
      c.fillRect(h.x * k - 1, h.y * k - 1, k + 2, k + 2);
    }
    c.fillStyle = '#fff'; c.fillRect(g.p.x * k - 1, g.p.y * k - 1, k + 2, k + 2);
  }
}

/** Ilustrasi layar judul: rombongan siluman di mulut goa. */
export function drawTitle(canvas, now, cls) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3), cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
  if (!cw || !ch) return;
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  const c = canvas.getContext('2d'), s = Math.max(2, Math.round(ch / 118)), w = Math.ceil(cw / s), h = Math.ceil(ch / s), mid = w / 2;
  const flick = calm.matches ? 0 : Math.sin(now / 150) + Math.sin(now / 63) * 0.6;
  c.imageSmoothingEnabled = false;
  const box = (x, y, a, b, col) => { c.fillStyle = col; c.fillRect(Math.round(x) * s, Math.round(y) * s, Math.ceil(a) * s, Math.ceil(b) * s); };
  box(0, 0, w, h, '#7d3527');
  // Tiga lapis dinding goa, makin dekat makin gelap.
  const glow = c.createRadialGradient(mid * s, h * 0.55 * s, 0, mid * s, h * 0.55 * s, h * 0.75 * s);
  glow.addColorStop(0, '#ffb35c'); glow.addColorStop(0.45, '#d8583a'); glow.addColorStop(1, '#6e2b25');
  c.fillStyle = glow; c.fillRect(0, 0, cw, ch);
  [['#5a2623', 0.62, 9, 1], ['#2f1a1d', 0.8, 14, 2], ['#141a1a', 1.02, 20, 3]].forEach(([col, reach, len, seed]) => {
    const half = h * reach;
    for (let x = 0; x < w; x++) {
      const e = Math.abs(x - mid) / half, tooth = Math.pow(1 - Math.abs(((x + seed * 5) % 13) / 6.5 - 1), 1.6) * len * (0.45 + noise(Math.floor((x + seed * 5) / 13), seed));
      const roof = e >= 1 ? h : h * 0.1 + h * 0.75 * Math.pow(e, 3.2) + tooth - (3 - seed) * 2;
      box(x, 0, 1, roof, col);
      if (seed === 3) box(x, h * 0.82 + noise(x >> 2, 5) * 3 - Math.max(0, e - 0.75) * 34, 1, h, col);
    }
  });
  const put = (name, x, y, k, tint = 0) => {
    const im = sprite(name), a = im.width * k * s, b = im.height * k * s, X = Math.round((x - im.width * k / 2) * s), Y = Math.round((y - im.height * k) * s);
    c.drawImage(im, X, Y, a, b);
    if (tint) { c.globalAlpha = tint; c.drawImage(sprite(name, '#2a1216'), X, Y, a, b); c.globalAlpha = 1; }
  };
  const bob = (n) => (calm.matches ? 0 : Math.round(Math.sin(now / 500 + n)));
  const ground = h * 0.84, spread = Math.min(1, w / 190);
  put('buto', mid, ground - 2 + bob(0) * 0.5, 3.5, 0.18);
  put('kunti', mid - 48 * spread, h * 0.52 + bob(1) * 2, 2, 0.1); put('kuyang', mid + 47 * spread, h * 0.5 + bob(2) * 2, 2, 0.1);
  put('genderuwo', mid - 42 * spread, ground, 2, 0.12); put('leak', mid + 43 * spread, ground, 2, 0.08);
  if (w > 130) { put('pocong', mid - 68 * spread, ground + bob(3), 2); put('celeng', mid + 70 * spread, ground, 2); }
  if (w > 110) { put('tuyul', mid - 23, ground + 3, 1.5); put('jenglot', mid + 24, ground + 3, 1.5); }
  // Pemain dari depan, memunggungi cahaya obor.
  const halo = c.createRadialGradient(mid * s, (ground + 2) * s, 0, mid * s, (ground + 2) * s, (26 + flick) * s);
  halo.addColorStop(0, 'rgba(255,200,110,.55)'); halo.addColorStop(1, 'rgba(255,160,70,0)');
  c.fillStyle = halo; c.fillRect(0, 0, cw, ch);
  put(cls, mid, ground + 9, 2);
  for (let i = 0; i < 26; i++) { const t = calm.matches ? 0.4 : (now / 5200 + noise(i, 8)) % 1; box(mid + (noise(i, 9) - 0.5) * w * 0.8 + Math.sin(t * 7 + i) * 4, h * (0.95 - t * 0.85), 1, 1, i % 3 ? '#ffb35c' : '#ffe08a'); }
}
