// Efek suara disintesis langsung, tanpa berkas audio.
let ctx = null;
export const sound = { on: true, music: true };

function tone(freq, to, dur, type = 'square', vol = 0.05, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), v = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  v.gain.setValueAtTime(vol, t);
  v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v).connect(ctx.destination);
  o.start(t); o.stop(t + dur);
}

// Nada pelog kira-kira, supaya fanfarenya terdengar seperti gamelan.
const PELOG = [294, 318, 347, 416, 441, 470, 525, 588];
const gong = (notes, gap = 0.11) => notes.forEach((n, i) => { tone(PELOG[n], PELOG[n], 0.6, 'sine', 0.09, i * gap); tone(PELOG[n] * 2.7, PELOG[n] * 2.7, 0.2, 'sine', 0.02, i * gap); });

const FX = {
  hit: () => tone(210, 70, 0.09, 'square', 0.05), ouch: () => tone(130, 45, 0.18, 'sawtooth', 0.07), miss: () => tone(500, 900, 0.06, 'sine', 0.03),
  die: () => tone(260, 40, 0.25, 'triangle', 0.1), coin: () => { tone(980, 980, 0.05, 'square', 0.025); tone(1310, 1310, 0.12, 'square', 0.025, 0.05); },
  pickup: () => tone(440, 740, 0.1, 'triangle', 0.07), chest: () => gong([0, 3, 4]), equip: () => tone(320, 520, 0.09, 'square', 0.03),
  use: () => tone(360, 620, 0.2, 'sine', 0.08), shot: () => tone(720, 160, 0.16, 'sawtooth', 0.04), spin: () => tone(180, 640, 0.18, 'sawtooth', 0.04),
  jab: () => tone(900, 1200, 0.07, 'square', 0.05), windup: () => tone(150, 330, 0.16, 'triangle', 0.05), roll: () => tone(300, 110, 0.16, 'triangle', 0.07),
  bonk: () => tone(110, 40, 0.25, 'square', 0.08), spit: () => tone(520, 150, 0.2, 'sawtooth', 0.04),
  slash: () => tone(620, 180, 0.09, 'triangle', 0.06), tired: () => tone(140, 100, 0.1, 'sine', 0.06),
  say: () => gong([4, 7], 0.07),
  alert: () => tone(620, 760, 0.07, 'square', 0.03), level: () => gong([0, 3, 4, 7]), floor: () => gong([4, 1, 0], 0.18),
  bitten: () => tone(170, 80, 0.1, 'square', 0.04), summon: () => { tone(90, 210, 0.35, 'sawtooth', 0.08); tone(210, 80, 0.3, 'sawtooth', 0.06, 0.3); }, 'altar-used': () => gong([1, 0, 4], 0.2), prize: () => gong([3, 4, 7], 0.12),
  spot: () => gong([4, 7], 0.09), rescue: () => gong([0, 3, 4, 7], 0.09), ultimate: () => { tone(80, 480, 0.5, 'sawtooth', 0.09); gong([0, 4]); },
  slam: () => tone(90, 25, 0.4, 'sawtooth', 0.12), roar: () => tone(70, 150, 0.6, 'sawtooth', 0.1), win: () => gong([0, 1, 3, 4, 7, 4, 7], 0.16), dead: () => gong([4, 3, 1, 0], 0.28),
};

function wake() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}

export function playEvents(events) {
  if (!sound.on || !events.length) return;
  try {
    wake();
    for (const t of new Set(events.map((e) => e.t))) FX[t]?.();
  } catch { sound.on = false; }
}

// ---------------------------------------------------------------- gamelan
// Tiap wilayah punya balungan (kerangka lagu) 16 ketuk; 0 berarti diam.
// Bonang mengisi di antara ketukan, gong menutup tiap putaran.
const SONGS = {
  batu: { beat: 0.62, low: 0.5, notes: [1, 0, 3, 2, 1, 0, 5, 0, 6, 5, 3, 0, 2, 3, 1, 0] },
  akar: { beat: 0.56, low: 0.5, notes: [3, 5, 0, 3, 2, 0, 1, 2, 3, 0, 6, 5, 3, 2, 0, 1] },
  air: { beat: 0.7, low: 0.5, notes: [5, 0, 6, 0, 8, 0, 6, 5, 0, 3, 0, 5, 3, 0, 2, 0] },
  kubur: { beat: 0.82, low: 0.375, notes: [2, 0, 0, 1, 0, 0, 2, 3, 0, 0, 2, 0, 1, 0, 0, 0] },
  tahta: { beat: 0.36, low: 0.5, notes: [1, 1, 5, 1, 6, 5, 1, 2, 1, 1, 5, 6, 8, 6, 5, 2], drum: true },
};

function strikeBar(c, out, t, freq, vol, ring) {
  // Parsial tak selaras inilah yang membuatnya terdengar seperti logam.
  for (const [ratio, part, life] of [[1, 1, 1], [2.76, 0.28, 0.4], [5.4, 0.1, 0.16]]) {
    const o = c.createOscillator(), v = c.createGain();
    o.frequency.value = freq * ratio;
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(vol * part, t + 0.006);
    v.gain.exponentialRampToValueAtTime(0.0001, t + ring * life);
    o.connect(v).connect(out);
    o.start(t); o.stop(t + ring * life + 0.02);
  }
}

/** Jadwalkan satu ketukan lagu. Dipisah dari jam supaya bisa dirender offline saat dites. */
export function scheduleBeat(c, out, name, n, t) {
  const song = SONGS[name], step = n % 16, note = song.notes[step], hz = (k) => PELOG[k - 1];
  if (note) strikeBar(c, out, t, hz(note), 0.05, song.beat * 3);
  const next = song.notes[(step + 1) % 16] || note;
  // Bonang masuk mulai putaran kedua, dan jeda tiap putaran keempat.
  if (next && Math.floor(n / 16) % 4 > 0) for (const half of [0.5, 0.75]) strikeBar(c, out, t + song.beat * half, hz(next) * 2, 0.014, 0.5);
  if (step === 0) strikeBar(c, out, t, 294 * song.low * 0.5, 0.13, 5);
  if (step === 8) strikeBar(c, out, t, 416 * song.low, 0.05, 2.5);
  if (song.drum && [0, 3, 4, 6].includes(step % 8)) {
    const o = c.createOscillator(), v = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    v.gain.setValueAtTime(0.12, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(v).connect(out); o.start(t); o.stop(t + 0.22);
  }
}

let track = null, bus = null, beatNo = 0, nextAt = 0, clock = 0;
/** Mainkan lagu satu wilayah, atau hentikan dengan null. Panggil dari klik atau tombol. */
export function setMusic(name) {
  const want = sound.on && sound.music ? name : null;
  if (want === track) return;
  try {
    if (want) wake();
    // Lagu lama memudar di jalurnya sendiri.
    if (bus) { const old = bus; old.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(() => old.disconnect(), 2500); bus = null; }
    clearInterval(clock);
    track = want;
    if (!want) return;
    bus = ctx.createGain();
    bus.gain.value = 0.8;
    bus.connect(ctx.destination);
    beatNo = 0;
    nextAt = ctx.currentTime + 0.4;
    clock = setInterval(tick, 150);
  } catch { sound.music = false; }
}

function tick() {
  if (document.hidden || ctx.state !== 'running') return;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.1; // tab baru dibuka lagi
  while (nextAt < ctx.currentTime + 0.5) {
    scheduleBeat(ctx, bus, track, beatNo++, nextAt);
    nextAt += SONGS[track].beat;
  }
}
