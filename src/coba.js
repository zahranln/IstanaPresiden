// Layar versi coba aksi penuh: gambar dan masukan. Aturannya ada di aksi.js.
import { HERO, RAT, newDuel, press, step } from './aksi.js';
import { H, W } from './map.js';
import { Renderer } from './render.js';
import { sprite } from './sprites.js';
import { playEvents, setMusic } from './audio.js';

const $ = (id) => document.getElementById(id);
const A = 12; // piksel seni per petak, sama dengan render.js
const calm = matchMedia('(prefers-reduced-motion: reduce)');

class DuelView extends Renderer {
  push(events, now) {
    super.push(events, now);
    for (const e of events) if (e.t === 'tired') {
      this.fx = this.fx.filter((f) => f.text !== 'capek');
      this.fx.push({ k: 'text', x: e.x, y: e.y, text: 'capek', at: now, dur: 600, color: '#b9b6a2' });
    }
  }

  draw(g, now) {
    this.resize();
    this.paintFloor(g);
    const { ctx, s } = this, { p, rat } = g, u = A * s, cw = this.canvas.width, ch = this.canvas.height;
    this.cam ??= { x: p.x, y: p.y };
    this.cam.x += (p.x - this.cam.x) * 0.18; this.cam.y += (p.y - this.cam.y) * 0.18;
    this.shake = calm.matches || this.shake < 0.3 ? 0 : this.shake * 0.86;
    const jolt = () => (Math.random() - 0.5) * this.shake * this.dpr;
    this.ox = Math.round(cw / 2 - (this.cam.x + 0.5) * u + jolt());
    this.oy = Math.round(ch / 2 - (this.cam.y + 0.5) * u + jolt());
    const px = (x) => this.ox + x * u, py = (y) => this.oy + y * u, mid = (o) => [px(o.x) + u / 2, py(o.y) + u / 2];
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a0e0e'; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(this.floor, this.ox, this.oy, W * u, H * u);
    for (const [x, y] of this.torches) this.torch(px(x), py(y), s, now + x * 400);

    const fan = (o, aim, reach, from, to) => {
      const a = Math.atan2(aim[1], aim[0]), [x, y] = mid(o);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, reach * u, a + from, a + to); ctx.closePath();
    };
    // Aba-aba merah sebentuk dengan jangkauan terkamannya, dan terisi penuh tepat saat menghantam.
    if (rat?.doing === 'ancang' || rat?.doing === 'serang') {
      const o = rat.doing === 'serang' ? rat.from : rat, full = rat.doing === 'serang' ? 1 : rat.t / RAT.windup;
      ctx.fillStyle = 'rgba(230,50,35,.28)'; fan(o, rat.aim, RAT.reach, -RAT.half, RAT.half); ctx.fill();
      ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = s; ctx.stroke();
      ctx.fillStyle = `rgba(230,50,35,${rat.doing === 'serang' ? 0.8 : 0.4})`; fan(o, rat.aim, RAT.reach * full, -RAT.half, RAT.half); ctx.fill();
    }

    const put = (name, x, y, { flash = '', alpha = 1, dy = 0, spin = 0 } = {}) => {
      const c = sprite(name, flash), w = c.width * s, h = c.height * s;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(Math.round(px(x) + u / 2), Math.round(py(y) + u * 0.8 - h / 2 + dy * s));
      ctx.rotate(spin);
      ctx.drawImage(c, Math.round(-w / 2), Math.round(-h / 2), w, h);
      ctx.restore();
    };
    this.fx = this.fx.filter((f) => now - f.at < f.dur);
    const struck = (color) => this.fx.some((f) => f.k === 'text' && f.color === color && now - f.at < 90);
    const hop = (o, on) => (on && !calm.matches ? -Math.abs(Math.sin(now / 70 + o.x)) : 0);
    for (const o of [p, rat].filter(Boolean).sort((a, b) => a.y - b.y)) {
      const [x, y] = mid(o);
      ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(x, y + 0.28 * u, o.r * u, o.r * u * 0.5, 0, 0, 7); ctx.fill();
      if (o === rat) {
        put('tikus', rat.x, rat.y, { flash: struck('#fff4dc') ? '#fff4dc' : '', dy: hop(rat, rat.doing === 'kejar') });
        ctx.fillStyle = '#150d12'; ctx.fillRect(x - 5 * s, y - 8 * s, 10 * s, 2 * s);
        ctx.fillStyle = '#de4a32'; ctx.fillRect(x - 5 * s, y - 8 * s, (10 * s * rat.hp) / rat.maxhp, 2 * s);
        if (rat.doing === 'lengah') this.label('✶', x + 5 * s, y - 11 * s, 6 * s, '#ffd45e');
        continue;
      }
      const roll = p.doing === 'guling';
      put('pendekar', p.x, p.y, {
        flash: struck('#ff6a52') ? '#de4a32' : '', dy: hop(p, p.moving), alpha: g.over ? 0.3 : roll && p.t < HERO.roll.safe ? 0.6 : 1,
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
    this.light(...mid(p), u, now, cw, ch);
    this.effects(now, px, py, u, s, put);
  }
}

const DIRS = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] };

/** Buka versi coba. `ui` berisi alat panel dari main.js, dan `ui.exit` kembali ke layar judul. */
export function startTrial({ el, open, close, panel, exit }) {
  const view = new DuelView($('trial-view')), held = new Set(), off = new AbortController(), on = (target, type, fn) => target.addEventListener(type, fn, { signal: off.signal });
  let g = newDuel(), last = performance.now(), ended = false;
  $('title').hidden = true;
  $('trial').hidden = false;
  document.activeElement?.blur();
  setMusic('batu');

  const leave = () => { off.abort(); close(); setMusic(null); $('trial').hidden = true; exit(); };
  const again = () => { close(); g = newDuel(); view.reset(); ended = false; };
  const pause = () => { held.clear(); open('Jeda', ...[['Lanjut', close], ['Ulang dari awal', again], ['Keluar ke layar judul', leave]].map(([t, onclick]) => el('button', { class: 'pick', onclick }, t))); };
  const lost = () => open('Kamu tumbang', el('p', {}, `Tikus Goa yang kamu kalahkan: ${g.kills}.`), el('div', { class: 'row' }, el('button', { class: 'main', onclick: again }, 'Coba lagi'), el('button', { onclick: leave }, 'Keluar')));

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
    $('trial-hp').lastElementChild.textContent = `Nyawa ${p.hp}/${p.maxhp}`;
    $('trial-stamina').firstElementChild.style.width = `${p.stamina}%`;
    $('trial-stamina').className = `bar${p.stamina < HERO.slash.cost ? ' low' : ''}`;
    $('trial-kills').textContent = `Tikus tumbang: ${g.kills}`;
    if (g.over && !ended) { ended = true; setTimeout(() => { if (!off.signal.aborted && g.over) lost(); }, 900); }
  }
  requestAnimationFrame(frame);
}
