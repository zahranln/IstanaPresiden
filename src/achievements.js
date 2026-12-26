// Prasasti: pencapaian yang tersimpan antar permainan.
// `test(g, total)` menerima state game sekarang dan catatan seumur hidup.
import { CLASSES } from './data.js';

export const ACHIEVEMENTS = {
  pertama: { name: 'Tetes Pertama', desc: 'Tumbangkan satu siluman.', test: (g) => g.kills >= 1 },
  blorong: { name: 'Sisik Emas', desc: 'Kalahkan Nyi Blorong.', test: (g) => g.slain.blorong > 0 },
  dalam: { name: 'Makin Gelap', desc: 'Capai lantai 6.', test: (g) => g.depth >= 6 },
  kaya: { name: 'Juragan Kepeng', desc: 'Pegang 250 kepeng sekaligus.', test: (g) => g.p.gold >= 250 },
  tuyul: { name: 'Kembalikan Uangku', desc: 'Tumbangkan 5 tuyul dalam satu petualangan.', test: (g) => g.slain.tuyul >= 5 },
  sesajen: { name: 'Akrab dengan Altar', desc: 'Memberi sesajen 3 kali dalam satu petualangan.', test: (g) => g.offered >= 3 },
  nekat: { name: 'Di Ujung Tanduk', desc: 'Kalahkan bos dengan sisa nyawa di bawah 20%.', test: (g) => g.events.some((e) => e.t === 'die' && ['blorong', 'buto'].includes(e.k)) && !(g.over && !g.over.win) && g.p.hp < g.p.maxhp * 0.2 },
  seratus: { name: 'Pembasmi', desc: 'Tumbangkan 100 siluman sepanjang hidupmu.', test: (g, total) => total.kills + g.kills - (g.banked || 0) >= 100 },
  menang: { name: 'Pahlawan Desa', desc: 'Bawa pulang mustika.', test: (g) => !!g.over?.win },
  bersih: { name: 'Tangan Bersih', desc: 'Menang tanpa pernah memberi sesajen.', test: (g) => !!g.over?.win && !g.offered },
  kilat: { name: 'Lari dari Gelap', desc: 'Menang dalam 1.200 giliran.', test: (g) => !!g.over?.win && g.turn <= 1200 },
  penyelamat: { name: 'Pulang Bersama', desc: 'Bebaskan 3 warga dalam satu petualangan.', test: (g) => g.saved >= 3 },
  pilihan: { name: 'Bukan Siluman Biasa', desc: 'Tumbangkan 5 siluman pilihan dalam satu petualangan.', test: (g) => g.elites >= 5 },
  dasar: { name: 'Tak Ada Dasarnya', desc: 'Capai lantai 12 di Goa Tanpa Dasar.', test: (g) => g.depth >= 12 },
  semua: { name: 'Empat Penjuru', desc: 'Menang dengan keempat jagoan.', test: (g, total) => !!g.over?.win && Object.keys(CLASSES).every((k) => k === g.p.cls || total.wins.includes(k)) },
};

/** Prasasti yang baru saja didapat dan belum ada di `total.have`. */
export function newlyEarned(g, total) {
  return Object.keys(ACHIEVEMENTS).filter((k) => !total.have.includes(k) && ACHIEVEMENTS[k].test(g, total));
}

/** Catatan seumur hidup dari teks tersimpan; data rusak jadi catatan kosong. */
export function readTotals(json) {
  let t = null;
  try { t = JSON.parse(json); } catch { /* catatan rusak */ }
  const list = (v) => (Array.isArray(v) ? v.filter((k) => typeof k === 'string') : []);
  return { kills: Number(t?.kills) || 0, wins: list(t?.wins), have: list(t?.have) };
}
