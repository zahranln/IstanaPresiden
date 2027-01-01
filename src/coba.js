// Layar versi coba aksi penuh: gambar dan masukan. Aturannya ada di aksi.js.
import { ARENA, FOES, HERO, INTRO, newDuel, newVillage, press, step, waveFoes } from './aksi.js';
import { night, paintVillage } from './malam.js';
import { H, W } from './map.js';
import { Renderer } from './render.js';
import { sprite } from './sprites.js';
import { playEvents, setMusic } from './audio.js';

const $ = (id) => document.getElementById(id);
const A = 12; // piksel seni per petak, sama dengan render.js
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const WHOLE = { x: [0, W - 1], y: [0, H - 1] };

class DuelView extends Renderer {
  paintFloor(g) {
    if (!g.map) return super.paintFloor(g);
    if (this.floorKey === g.map) return;
    this.floorKey = g.map;
    this.torches = [];
    this.lamps = paintVillage(this.floor.getContext('2d'), g.map);
  }

  /** Malam digelapkan sebelum siluman dan aba-abanya digambar, jadi bahaya selalu terbaca. */
  dusk(g, now, px, py, u, s) {
    const { ctx } = this, wave = (n) => (calm.matches ? 0 : Math.sin(now / 900 + n));
    const seen = (x, y, r, a) => [this.ox / s + x, this.oy / s + y, r, a], hero = seen((g.p.x + 0.5) * A, (g.p.y + 0.5) * A, 78 + wave(0), 1);
    ctx.drawImage(night(Math.ceil(this.canvas.width / s), Math.ceil(this.canvas.height / s), [hero, ...this.lamps.map((l) => seen(...l))]), 0, 0, Math.ceil(this.canvas.width / s) * s, Math.ceil(this.canvas.height / s) * s);
    for (let i = 0; i < 40; i++) { // kunang-kunang
      ctx.fillStyle = `rgba(216,240,122,${0.5 + wave(i * 3) * 0.4})`;
      ctx.fillRect(px((i * 17.3) % W + wave(i) * 0.6), py((i * 11.7) % H + wave(i * 2) * 0.4), s, s);
    }
    g.map.fog.forEach((i, n) => {
      for (let k = 0; k < 3; k++) { // gumpalan tak beraturan yang melayang pelan
        const x = px(i % W) + u * (0.5 + Math.sin(n * 7 + k * 2.1) * 0.35 + wave(n + k) * 0.2), y = py(Math.floor(i / W)) + u * (0.5 + Math.sin(n * 5 + k * 3.7) * 0.3);
        ctx.fillStyle = 'rgba(190,210,230,.2)';
        ctx.beginPath(); ctx.ellipse(x, y, u * (0.7 + (k % 2) * 0.35), u * 0.36, 0, 0, 7); ctx.fill();
      }
    });
  }

  push(events, now) {
    super.push(events, now);
    if (events.some((e) => e.t === 'bonk')) this.shake = 6;
    for (const e of events) if (e.t === 'tired') {
      this.fx = this.fx.filter((f) => f.text !== 'capek');
      this.fx.push({ k: 'text', x: e.x, y: e.y, text: 'capek', at: now, dur: 600, color: '#b9b6a2' });
    }
  }

  draw(g, now) {
    this.resize();
    this.paintFloor(g);
    const { ctx, s } = this, { p } = g, u = A * s, cw = this.canvas.width, ch = this.canvas.height;
    // Seluruh arena terlihat kalau muat; di layar sempit kamera mengikuti jagoan sampai tepi arena.
    const edge = g.map ? WHOLE : ARENA, aim = (v, [a, b], view) => (b - a + 1 <= view ? (a + b) / 2 : Math.max(a + (view - 1) / 2, Math.min(b - (view - 1) / 2, v)));
    const eye = { x: aim(p.x, edge.x, cw / u), y: aim(p.y, edge.y, ch / u) };
    this.cam ??= eye;
    this.cam.x += (eye.x - this.cam.x) * 0.18; this.cam.y += (eye.y - this.cam.y) * 0.18;
    this.shake = calm.matches || this.shake < 0.3 ? 0 : this.shake * 0.86;
    const jolt = () => (Math.random() - 0.5) * this.shake * this.dpr;
    this.ox = Math.round(cw / 2 - (this.cam.x + 0.5) * u + jolt());
    this.oy = Math.round(ch / 2 - (this.cam.y + 0.5) * u + jolt());
    const px = (x) => this.ox + x * u, py = (y) => this.oy + y * u, mid = (o) => [px(o.x) + u / 2, py(o.y) + u / 2];
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a0e0e'; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(this.floor, this.ox, this.oy, W * u, H * u);
    for (const [x, y] of this.torches) this.torch(px(x), py(y), s, now + x * 400);

    if (g.map) this.dusk(g, now, px, py, u, s);

    const fan = (o, aim, reach, from, to) => {
      const a = Math.atan2(aim[1], aim[0]), [x, y] = mid(o);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, reach * u, a + from, a + to); ctx.closePath();
    };
    // Aba-aba merah sebentuk dengan jangkauan serangannya, dan terisi penuh tepat saat menghantam.
    for (const f of g.foes) if (f.doing === 'ancang' || f.doing === 'serang') this.warn(f, u, s, mid, fan);

    const put = (name, x, y, { flash = '', alpha = 1, dy = 0, spin = 0 } = {}) => {
      const c = sprite(name, flash), w = c.width * s, h = c.height * s;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(Math.round(px(x) + u / 2), Math.round(py(y) + u * 0.8 - h / 2 + dy * s));
      ctx.rotate(spin);
      ctx.drawImage(c, Math.round(-w / 2), Math.round(-h / 2), w, h);
      ctx.restore();
    };
    for (const o of g.map?.herbs || []) put('jamu', o.x, o.y, { dy: calm.matches ? 0 : Math.sin(now / 350) });
    this.fx = this.fx.filter((f) => now - f.at < f.dur);
    const struck = (o, color) => this.fx.some((f) => f.k === 'text' && f.color === color && now - f.at < 90 && Math.hypot(f.x - o.x, f.y - o.y) < 0.4);
    const hop = (o, on) => (on && !calm.matches ? -Math.abs(Math.sin(now / 70 + o.x)) : 0);
    for (const o of [p, ...g.foes].sort((a, b) => a.y - b.y)) {
      const [x, y] = mid(o);
      ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(x, y + 0.28 * u, o.r * u, o.r * u * 0.5, 0, 0, 7); ctx.fill();
      if (o !== p) {
        const lift = o.air ? Math.sin((o.t / FOES[o.k].strike) * Math.PI) * 14 : o.k === 'kunti' || o.k === 'kuyang' ? 2 + Math.sin(now / 260) : 0, top = y - (sprite(o.k).height - 1 + lift) * s;
        put(o.k, o.x, o.y, { flash: struck(o, '#fff4dc') ? '#fff4dc' : '', alpha: o.doing === 'muncul' ? 0.5 : o.ghost ? 0.8 : 1, dy: (o.ghost ? 0 : hop(o, o.doing === 'kejar' || o.doing === 'kabur')) - lift });
        ctx.fillStyle = '#150d12'; ctx.fillRect(x - 5 * s, top, 10 * s, 2 * s);
        ctx.fillStyle = '#de4a32'; ctx.fillRect(x - 5 * s, top, (10 * s * o.hp) / o.maxhp, 2 * s);
        if (o.loot) { ctx.fillStyle = '#84c552'; ctx.fillRect(x - 5 * s, top - 3 * s, (10 * s * Math.min(o.loot, HERO.max)) / HERO.max, 2 * s); } // stamina yang dicurinya
        if (o.doing === 'lengah') this.label('✶', x + 5 * s, top - 3 * s, 6 * s, '#ffd45e');
        continue;
      }
      const roll = p.doing === 'guling';
      put('pendekar', p.x, p.y, {
        flash: struck(p, '#ff6a52') ? '#de4a32' : '', dy: hop(p, p.moving), alpha: g.over ? 0.3 : roll && p.t < HERO.roll.safe ? 0.6 : 1,
        spin: roll && !calm.matches ? (p.t / HERO.roll.end) * 6.28 * (p.face[0] < 0 ? -1 : 1) : 0,
      });
      // Panah kecil di depan badan: ke sinilah tebasan akan jatuh.
      ctx.save();
      ctx.translate(x + p.face[0] * 0.72 * u, y + p.face[1] * 0.72 * u); ctx.rotate(Math.atan2(p.face[1], p.face[0]));
      ctx.fillStyle = '#f2bd42cc'; ctx.beginPath(); ctx.moveTo(2 * s, 0); ctx.lineTo(-s, -2 * s); ctx.lineTo(-s, 2 * s); ctx.fill();
      ctx.restore();
    }
    const cut = HERO.slash;
    if (p.doing === 'tebas') {
      const sweep = Math.max(0, Math.min(1, (p.t - cut.from) / (cut.to - cut.from))), fade = 1 - Math.max(0, (p.t - cut.to) / (cut.end - cut.to));
      if (sweep > 0) {
        const edge = -cut.half + sweep * 2 * cut.half;
        ctx.fillStyle = `rgba(244,234,210,${0.35 * fade})`; fan(p, p.face, cut.reach, -cut.half, edge); ctx.fill();
        const a = Math.atan2(p.face[1], p.face[0]), [x, y] = mid(p);
        ctx.strokeStyle = `rgba(255,248,232,${fade})`; ctx.lineWidth = 2 * s;
        ctx.beginPath(); ctx.arc(x, y, cut.reach * u - s, a - cut.half, a + edge); ctx.stroke();
      }
    }
    for (const b of g.bolts) {
      const [x, y] = mid(b);
      ctx.fillStyle = '#de4a32'; ctx.fillRect(x - 3 * s, y - 3 * s, 6 * s, 6 * s);
      ctx.fillStyle = '#ffd45e'; ctx.fillRect(x - 1.5 * s, y - 1.5 * s, 3 * s, 3 * s);
    }
    if (!g.map) this.light(...mid(p), u, now, cw, ch);
    this.effects(now, px, py, u, s, put);
    if (g.map && g.foes.length && Math.hypot(p.x - g.map.gate.x, p.y - g.map.gate.y) < 1.5) this.label('Kalahkan semua siluman dulu', cw / 2, ch * 0.75, 8 * s, '#f4ead2');
    const intro = g.map && g.time - g.map.at < 2600;
    if (intro || (g.wave && g.time - g.waveAt < 2200)) {
      const fresh = intro ? 'Cari gapura di tempat terjauh' : waveTips(g);
      this.label(intro ? `Desa malam ${g.depth}` : g.map ? (g.map.fight ? 'Kabut turun!' : 'Ada siluman!') : `Gelombang ${g.wave}`, cw / 2, ch * 0.2, 13 * s, '#ffd77a');
      if (fresh) this.label(fresh, cw / 2, ch * 0.2 + 13 * s, Math.min(7 * s, cw / fresh.length / 0.6), '#f4ead2');
    }
  }

  warn(f, u, s, mid, fan) {
    const { ctx } = this, d = FOES[f.k], hot = f.doing === 'serang', full = hot ? 1 : f.t / d.windup, o = hot ? f.from : f, [x, y] = mid(o);
    ctx.lineWidth = s; ctx.strokeStyle = '#ff5a3c';
    const fill = (alpha) => { ctx.fillStyle = `rgba(230,50,35,${alpha})`; ctx.fill(); };
    if (d.half) {
      if (d.half > 3) { // hantaman ke segala arah
        const ring = (r) => { ctx.beginPath(); ctx.arc(x, y, r * u, 0, 7); };
        ring(d.reach); fill(0.28); ctx.stroke();
        ring(d.reach * full); fill(hot ? 0.8 : 0.4);
        return;
      }
      fan(o, f.aim, d.reach, -d.half, d.half); fill(0.28); ctx.stroke();
      fan(o, f.aim, d.reach * full, -d.half, d.half); fill(hot ? 0.8 : 0.4);
    } else if (f.k === 'pocong') {
      const [tx, ty] = mid(f.to), part = hot ? 1 : full, ring = (r) => { ctx.beginPath(); ctx.arc(tx, ty, r * u, 0, 7); };
      ring(d.reach); fill(0.28); ctx.stroke();
      ring(d.reach * part); fill(0.3);
    } else {
      // Lajur seruduk selebar badan babi, atau garis bidik Leak selebar bola apinya.
      const pig = f.k === 'celeng', wide = (pig ? f.r : d.bolt.r) * u, len = (pig ? f.len + f.r : f.len) * u;
      if (!pig && hot) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(f.aim[1], f.aim[0]));
      ctx.beginPath(); ctx.rect(0, -wide, len, wide * 2); fill(0.28); ctx.stroke();
      ctx.beginPath(); ctx.rect(0, -wide, len * full, wide * 2); fill(0.4);
      ctx.restore();
    }
  }
}

export const startVillage = (ui) => startTrial(ui, newVillage);

/** Petunjuk untuk siluman yang pertama kali muncul di gelombang ini. */
function waveTips(g) {
  const before = new Set();
  for (let n = 1; n < g.wave && n <= INTRO; n++) waveFoes(g, n).forEach((k) => before.add(k));
  const k = g.wave <= INTRO && waveFoes(g, g.wave).find((o) => !before.has(o));
  return k && FOES[k].tip;
}

const DIRS = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] };

/** Buka mode aksi; `make` membuat arena gelombang atau desa malam. `ui` berisi alat panel dari main.js, dan `ui.exit` kembali ke layar judul. */
export function startTrial({ el, open, close, panel, exit }, make = newDuel) {
  const view = new DuelView($('trial-view')), held = new Set(), off = new AbortController(), on = (target, type, fn) => target.addEventListener(type, fn, { signal: off.signal });
  let g = make(), last = performance.now(), ended = false;
  $('title').hidden = true;
  $('trial').hidden = false;
  document.activeElement?.blur();
  setMusic(g.map ? 'kubur' : 'batu');

  const leave = () => { off.abort(); close(); setMusic(null); $('trial').hidden = true; exit(); };
  const again = () => { close(); g = make(); view.reset(); ended = false; };
  const pause = () => { held.clear(); open('Jeda', ...[['Lanjut', close], ['Ulang dari awal', again], ['Keluar ke layar judul', leave]].map(([t, onclick]) => el('button', { class: 'pick', onclick }, t))); };
  const lost = () => open('Kamu tumbang', el('p', {}, `Kamu bertahan sampai ${g.map ? `desa malam ${g.depth}` : `gelombang ${g.wave}`} dan mengalahkan ${g.kills} siluman.`), el('div', { class: 'row' }, el('button', { class: 'main', onclick: again }, 'Coba lagi'), el('button', { onclick: leave }, 'Keluar')));

  on(window, 'keydown', (e) => {
    if (panel.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches?.('button:focus-visible') && (e.code === 'Enter' || e.code === 'Space')) return;
    const act = { KeyJ: () => press(g, 'tebas'), Space: () => press(g, 'guling'), Escape: pause }[e.code];
    if (!act && !DIRS[e.code]) return;
    e.preventDefault();
    if (e.repeat) return;
    if (act) act(); else held.add(e.code);
  });
  on(window, 'keyup', (e) => held.delete(e.code));
  on(window, 'blur', () => { if (!panel.open && !g.over) pause(); });
  on($('trial-view'), 'pointerdown', (e) => { if (!e.button) press(g, 'tebas'); });
  on($('trial-menu'), 'click', pause);

  function frame(now) {
    if (off.signal.aborted) return;
    requestAnimationFrame(frame);
    const dt = Math.min(100, now - last), dir = [0, 1].map((n) => Math.sign([...held].reduce((sum, k) => sum + DIRS[k][n], 0)));
    last = now;
    if (!panel.open) step(g, dir, dt);
    view.push(g.events, now);
    playEvents(g.events);
    g.events.length = 0;
    view.draw(g, now);
    const { p } = g;
    $('trial-hp').firstElementChild.style.width = `${(p.hp / p.maxhp) * 100}%`;
    $('trial-hp').lastElementChild.textContent = `Nyawa ${p.hp}/${p.maxhp}${p.poison ? ', keracunan' : ''}`;
    $('trial-hp').className = `bar${p.poison ? ' sick' : ''}`;
    $('trial-stamina').firstElementChild.style.width = `${p.stamina}%`;
    $('trial-stamina').className = `bar${p.stamina < HERO.slash.cost ? ' low' : ''}`;
    $('trial-kills').textContent = `${g.map ? `Desa malam ${g.depth}` : `Gelombang ${g.wave}`}, tumbang ${g.kills}`;
    if (g.over && !ended) { ended = true; setTimeout(() => { if (!off.signal.aborted && g.over) lost(); }, 900); }
  }
  requestAnimationFrame(frame);
}
