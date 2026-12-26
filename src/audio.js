// Efek suara disintesis langsung, tanpa berkas audio.
let ctx = null;
export const sound = { on: true };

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
  alert: () => tone(620, 760, 0.07, 'square', 0.03), level: () => gong([0, 3, 4, 7]), floor: () => gong([4, 1, 0], 0.18),
  bitten: () => tone(170, 80, 0.1, 'square', 0.04), summon: () => { tone(90, 210, 0.35, 'sawtooth', 0.08); tone(210, 80, 0.3, 'sawtooth', 0.06, 0.3); }, 'altar-used': () => gong([1, 0, 4], 0.2), prize: () => gong([3, 4, 7], 0.12),
  slam: () => tone(90, 25, 0.4, 'sawtooth', 0.12), roar: () => tone(70, 150, 0.6, 'sawtooth', 0.1), win: () => gong([0, 1, 3, 4, 7, 4, 7], 0.16), dead: () => gong([4, 3, 1, 0], 0.28),
};

export function playEvents(events) {
  if (!sound.on || !events.length) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    for (const t of new Set(events.map((e) => e.t))) FX[t]?.();
  } catch { sound.on = false; }
}
