// RNG mulberry32. State-nya satu angka, jadi gampang ikut disimpan di save game.
export function hashSeed(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

/** Ambil angka acak [0,1) dan majukan `holder.rng`. */
export function rand(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const int = (h, min, max) => min + Math.floor(rand(h) * (max - min + 1));
export const chance = (h, p) => rand(h) < p;
export const pick = (h, list) => list[Math.floor(rand(h) * list.length)];

/** Pilih satu elemen dengan bobot `weight(el)`. */
export function weighted(h, list, weight) {
  let roll = rand(h) * list.reduce((sum, el) => sum + weight(el), 0);
  for (const el of list) if ((roll -= weight(el)) < 0) return el;
  return list[list.length - 1];
}

export function shuffle(h, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(h, 0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
