// Petunjuk pemula. Yang teratas dan syaratnya terpenuhi muncul lebih dulu.
import { BREATH } from './data.js';
import { KI_MAX, danger, jabs, seenMonsters, stairs, visible } from './game.js';
import { T, at } from './map.js';

const sees = (g, k) => g.props.some((p) => p.k === k && !p.used && visible(g).has(at(p.x, p.y)));

const TIPS = [
  ['teman', (g) => g.heroes?.some((h) => h.down && h !== g.p), 'Temanmu pingsan! Berjalanlah ke arahnya untuk membangunkannya.'],
  ['jamu', (g) => g.p.hp < g.p.maxhp * 0.45 && g.p.bag.some((i) => i.k === 'jamu'), 'Nyawamu menipis. Buka Tas dan gunakan Jamu Kuat, atau mundur ke lorong.'],
  ['sabet', (g) => jabs(g).length > 0, 'Petak kuning berarti sabetan cepat. Waktumu cuma sekejap untuk menyingkir atau Berguling!'],
  ['bahaya', (g) => danger(g).length > 0, 'Petak merah akan dihantam. Menyingkir, atau Berguling: kamu kebal selama berguling.'],
  ['napas', (g) => g.p.stamina < BREATH.attack, 'Stamina habis, jadi kamu tidak bisa menyerang atau berguling. Mundur atau tunggu supaya pulih.'],
  ['musuh', (g) => seenMonsters(g).some((m) => m.awake), 'Siluman melihatmu! Berjalanlah ke arahnya untuk menyerang, tapi jangan asal pukul: tunggu ayunannya meleset, baru balas.'],
  ['tidur', (g) => seenMonsters(g).some((m) => !m.awake), 'Tanda z berarti musuh masih tidur. Serangan pertamamu pasti kritis.'],
  ['pamungkas', (g) => g.p.ki >= KI_MAX, 'Jurus pamungkasmu penuh! Simpan untuk saat terkepung atau melawan bos.'],
  ['ranjau', (g) => [...visible(g)].some((i) => g.tiles[i] === T.TRAP), 'Lubang berduri itu ranjau bambu. Jalan otomatis akan menghindarinya.'],
  ['warga', (g) => sees(g, 'warga'), 'Kalahkan penjaganya, lalu berjalan ke arah warga untuk membebaskannya.'],
  ['sesajen', (g) => sees(g, 'sesajen'), 'Berjalan ke altar untuk melihat pilihannya. Kamu boleh menolak.'],
  ['tangga', (g) => !!stairs(g), 'Tangga sudah ketemu. Jelajahi dulu sisa lantai ini, karena barangnya kamu butuhkan nanti.'],
  ['awal', () => true, 'Ketuk peta untuk berjalan, atau tekan Jelajah supaya jagoanmu mencari jalan sendiri.'],
];

/** Petunjuk berikutnya yang cocok dan belum pernah dilihat, atau null. */
export function nextTip(g, seen) {
  const tip = TIPS.find(([id, when]) => !seen.has(id) && when(g));
  return tip ? { id: tip[0], text: tip[2] } : null;
}
