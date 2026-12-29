// Semua angka keseimbangan game ada di sini.
export const LAST_DEPTH = 8;
export const BAG_SIZE = 12;

export const FLOORS = [
  { name: 'Mulut Goa', theme: 'batu' },
  { name: 'Mulut Goa', theme: 'batu' },
  { name: 'Lorong Akar', theme: 'akar' },
  { name: 'Lorong Akar', theme: 'akar' },
  { name: 'Sungai Bawah Tanah', theme: 'air' },
  { name: 'Sungai Bawah Tanah', theme: 'air' },
  { name: 'Kuburan Tua', theme: 'kubur' },
  { name: 'Singgasana Buto Ijo', theme: 'tahta' },
];

const DEEP_THEMES = ['batu', 'air', 'kubur', 'akar'];
/** Nama dan tema lantai. Di bawah lantai 8 temanya berputar tanpa akhir. */
export const floorInfo = (depth) => FLOORS[depth - 1] || { name: 'Goa Tanpa Dasar', theme: DEEP_THEMES[(depth - LAST_DEPTH - 1) % 4] };

/** Pengali kekuatan siluman di bawah lantai 8. */
export const deepScale = (depth) => 1 + Math.max(0, depth - LAST_DEPTH) * 0.14;

// Siluman pilihan: langka, lebih kuat, dan selalu menjatuhkan barang.
export const ELITES = {
  ganas: { name: 'Ganas', atk: 1.35, hp: 1.3, speed: 1, def: 0, color: '#ff5a3c', desc: 'pukulannya jauh lebih sakit' },
  gesit: { name: 'Gesit', atk: 1, hp: 1.2, speed: 1.45, def: 0, color: '#6fe0d2', desc: 'bergerak lebih sering' },
  kebal: { name: 'Kebal', atk: 1, hp: 1.6, speed: 1, def: 2, color: '#f2bd42', desc: 'nyawa dan pertahanannya tebal' },
};

/** Stamina: biaya menyerang dan berguling, dan yang pulih di giliran tanpa keduanya. */
export const BREATH = { max: 100, attack: 30, roll: 30, regen: 20 };

/** Sabetan cepat siluman: peluangnya, lukanya dibanding ayunan penuh, dan lama aba-abanya dalam milidetik. */
export const JAB = { chance: 0.6, scale: 0.65, ms: 450 };

export const CLASSES = {
  pendekar: {
    name: 'Pendekar', hp: 34, atk: 5, def: 1, crit: 0.05, dodge: 0.03,
    weapon: 'golok', armor: 'lurik', bag: [{ k: 'jamu', n: 2 }],
    blurb: 'Tebal dan kuat. Cocok buat yang baru main.',
    ability: { name: 'Puting Beliung', desc: 'Menebas semua musuh di sekelilingmu.', cd: 8, kind: 'spin' },
    ultimate: { name: 'Amuk', desc: 'Selama 6 giliran seranganmu +60% dan memulihkan nyawa.', kind: 'fury' },
  },
  dukun: {
    name: 'Dukun', hp: 27, atk: 3, def: 0, crit: 0.03, dodge: 0.03,
    weapon: 'tongkat', armor: 'lurik', bag: [{ k: 'jamu', n: 2 }, { k: 'airsuci', n: 1 }],
    blurb: 'Badan ringkih, tapi bola apinya menembus zirah.',
    ability: { name: 'Bola Api', desc: 'Meledak di satu musuh dan membakar yang di dekatnya.', cd: 5, kind: 'fire' },
    ultimate: { name: 'Hujan Santet', desc: 'Api jatuh menimpa semua musuh yang terlihat.', kind: 'rain' },
  },
  pemburu: {
    name: 'Pemburu', hp: 26, atk: 4, def: 0, crit: 0.12, dodge: 0.08,
    weapon: 'pisau', armor: 'lurik', bag: [{ k: 'jamu', n: 2 }, { k: 'kemenyan', n: 1 }],
    blurb: 'Lincah, sering kritis, dan menyerang dari jauh.',
    ability: { name: 'Panah Bambu', desc: 'Memanah satu musuh yang terlihat.', cd: 4, kind: 'arrow' },
    ultimate: { name: 'Seribu Panah', desc: 'Enam panah beruntun ke musuh yang terlihat.', kind: 'volley' },
  },
  pawang: {
    name: 'Pawang', hp: 27, atk: 3, def: 0, crit: 0.05, dodge: 0.05,
    weapon: 'cambuk', armor: 'lurik', bag: [{ k: 'jamu', n: 2 }],
    blurb: 'Bertarung berdua dengan macan yang setia.',
    ability: { name: 'Panggil Macan', desc: 'Memanggil macan, atau memulihkan dan menariknya ke sisimu.', cd: 14, kind: 'pet' },
    ultimate: { name: 'Auman Raja', desc: 'Musuh yang terlihat pingsan 3 giliran, dan macan mengamuk 8 giliran.', kind: 'roar' },
  },
};

/** Kekuatan macan mengikuti level dan kekuatan jurus Pawang. */
export const petStats = (level, power) => ({ hp: Math.round((18 + level * 6) * power), atk: Math.round((4 + level * 1.4) * power) });

// speed 100 = satu aksi per giliran. ghost = kena dua kali lipat oleh air suci.
// sweep = lebar ayunan: 'busur' tiga petak di depannya, 'putar' semua petak di sekelilingnya.
export const MONSTERS = {
  tikus: { name: 'Tikus Goa', hp: 20, atk: 12, def: 0, xp: 3, speed: 100, depth: [1, 3], w: 10, ai: 'biasa', desc: 'Lemah, tapi jarang sendirian.' },
  tuyul: { name: 'Tuyul', hp: 24, atk: 12, def: 0, xp: 5, speed: 120, depth: [1, 6], w: 6, ai: 'maling', desc: 'Mencuri kepeng lalu kabur. Bunuh untuk merebutnya kembali.' },
  ular: { name: 'Ular Weling', hp: 26, atk: 16, def: 0, xp: 7, speed: 120, depth: [2, 4], w: 6, ai: 'racun', desc: 'Cepat dan berbisa, tapi tubuhnya rapuh.' },
  celeng: { name: 'Babi Ngepet', hp: 36, atk: 22, def: 1, xp: 8, speed: 100, depth: [2, 5], w: 8, ai: 'seruduk', desc: 'Menyeruduk kalau kamu berada segaris dengannya.' },
  jenglot: { name: 'Jenglot', hp: 34, atk: 23, def: 0, xp: 8, speed: 110, depth: [3, 6], w: 7, ai: 'racun', desc: 'Kukunya beracun.' },
  pocong: { name: 'Pocong', hp: 56, atk: 35, def: 1, xp: 13, speed: 100, depth: [3, 8], w: 9, ai: 'lompat', sweep: 'busur', ghost: true, desc: 'Melompat dua petak, lalu diam satu giliran.' },
  kuyang: { name: 'Kuyang', hp: 54, atk: 39, def: 1, xp: 14, speed: 110, depth: [4, 8], w: 7, ai: 'hisap', sweep: 'busur', ghost: true, desc: 'Menghisap darah untuk memulihkan diri.' },
  kunti: { name: 'Kuntilanak', hp: 64, atk: 52, def: 1, xp: 18, speed: 90, depth: [5, 8], w: 7, ai: 'tembus', sweep: 'busur', ghost: true, desc: 'Melayang menembus dinding.' },
  leak: { name: 'Leak', hp: 56, atk: 47, def: 1, xp: 19, speed: 90, depth: [5, 8], w: 6, ai: 'tembak', desc: 'Menyemburkan api dari jauh. Dekati secepatnya.' },
  genderuwo: { name: 'Genderuwo', hp: 110, atk: 62, def: 3, xp: 28, speed: 85, depth: [6, 8], w: 6, ai: 'pental', sweep: 'putar', desc: 'Pukulannya bisa mementalkanmu.' },
  blorong: { name: 'Nyi Blorong', hp: 130, atk: 28, def: 2, xp: 45, speed: 100, depth: [99, 99], w: 0, ai: 'blorong', sweep: 'busur', boss: true, desc: 'Menjaga tangga lantai 4. Bisanya menyembur lurus, jadi menyingkirlah ke samping.' },
  buto: { name: 'Buto Ijo', hp: 480, atk: 54, def: 4, xp: 150, speed: 100, depth: [99, 99], w: 0, ai: 'bos', sweep: 'busur', boss: true, desc: 'Jauhi petak merah sebelum hantamannya jatuh.' },
};

export const ITEMS = {
  // senjata
  pisau: { slot: 'weapon', name: 'Pisau Raut', atk: 1, crit: 0.05, tier: 0 },
  tongkat: { slot: 'weapon', name: 'Tongkat Rotan', atk: 1, power: 0.1, tier: 0 },
  cambuk: { slot: 'weapon', name: 'Cambuk', atk: 1, power: 0.1, tier: 0 },
  golok: { slot: 'weapon', name: 'Golok', atk: 2, tier: 1 },
  keris: { slot: 'weapon', name: 'Keris', atk: 3, crit: 0.1, trait: 'bisa', tier: 2 },
  tombak: { slot: 'weapon', name: 'Tombak', atk: 4, trait: 'tembus', tier: 3 },
  kujang: { slot: 'weapon', name: 'Kujang', atk: 5, crit: 0.08, trait: 'ganda', tier: 4 },
  tkpusaka: { slot: 'weapon', name: 'Tongkat Pusaka', atk: 3, power: 0.45, tier: 4 },
  gada: { slot: 'weapon', name: 'Gada Rujakpala', atk: 8, trait: 'pening', tier: 6 },
  // zirah
  lurik: { slot: 'armor', name: 'Baju Lurik', def: 1, tier: 0 },
  rompi: { slot: 'armor', name: 'Rompi Kulit', def: 2, tier: 2 },
  sisik: { slot: 'armor', name: 'Zirah Sisik', def: 3, tier: 4 },
  antakusuma: { slot: 'armor', name: 'Rompi Antakusuma', def: 4, dodge: 0.08, tier: 6 },
  // jimat
  jdarah: { slot: 'charm', name: 'Jimat Darah', leech: 0.15, tier: 2, desc: 'Memulihkan 15% dari kerusakan seranganmu.' },
  jangin: { slot: 'charm', name: 'Jimat Angin', dodge: 0.12, tier: 2, desc: 'Menghindar +12%.' },
  jemas: { slot: 'charm', name: 'Jimat Pesugihan', gold: 0.6, tier: 1, desc: 'Kepeng yang ditemukan +60%.' },
  japi: { slot: 'charm', name: 'Jimat Api', power: 0.35, tier: 3, desc: 'Kekuatan jurus +35%.' },
  // sekali pakai
  jamu: { name: 'Jamu Kuat', w: 12, price: 25, desc: 'Memulihkan setengah nyawa dan menghapus racun.' },
  sakti: { name: 'Jamu Sakti', w: 2, price: 60, desc: 'Nyawa maksimal +6, lalu pulih penuh.' },
  airsuci: { name: 'Air Suci', w: 5, price: 35, desc: 'Melukai semua musuh yang terlihat. Hantu kena dua kali lipat.' },
  kemenyan: { name: 'Kemenyan', w: 5, price: 25, desc: 'Membuat semua musuh yang terlihat pingsan 5 giliran.' },
  halimun: { name: 'Ajian Halimun', w: 4, price: 30, desc: 'Kamu tak terlihat selama 12 giliran.' },
  loncat: { name: 'Ajian Saipi Angin', w: 4, price: 20, desc: 'Berpindah seketika ke tempat acak yang jauh.' },
  peta: { name: 'Peta Lontar', w: 3, price: 20, desc: 'Membuka seluruh peta lantai ini.' },
  asah: { name: 'Batu Asah', w: 3, price: 45, desc: 'Senjata yang dipakai +1.' },
  benang: { name: 'Benang Tujuh Warna', w: 3, price: 45, desc: 'Zirah yang dipakai +1.' },
};

export const TRAITS = {
  bisa: 'Meracuni musuh selama 3 giliran.',
  tembus: 'Ikut menusuk musuh di belakang sasaran.',
  ganda: 'Peluang 25% menebas dua kali.',
  pening: 'Peluang 25% membuat musuh pingsan.',
};

export const PERKS = {
  nyawa: { name: 'Otot Kawat', desc: 'Nyawa maksimal +8 dan pulih 8.' },
  serang: { name: 'Tangan Besi', desc: 'Serangan +1.' },
  tahan: { name: 'Kulit Badak', desc: 'Pertahanan +1.' },
  kritis: { name: 'Mata Elang', desc: 'Peluang kritis +7%.' },
  hindar: { name: 'Langkah Kancil', desc: 'Peluang menghindar +6%.' },
  jurus: { name: 'Tenaga Dalam', desc: 'Kekuatan jurus +30%.' },
  cepat: { name: 'Napas Panjang', desc: 'Jeda jurus -1 giliran.' },
  pulih: { name: 'Semedi', desc: 'Istirahat lebih cepat dan memulihkan 15% lebih banyak.' },
};

export const OFFERS = {
  darah: { name: 'Persembahkan darah', desc: 'Nyawa maksimal -6 selamanya, lalu pilih satu ilmu.' },
  kepeng: { name: 'Persembahkan kepeng', desc: 'Senjata yang dipakai +1.' },
  sumpah: { name: 'Terima pusaka terkutuk', desc: 'Mendapat perlengkapan bagus, tapi tiga siluman datang menagih.' },
};
export const offerPrice = (depth) => 60 + depth * 20;

/** Pesan cepat di chat main bareng. */
export const SIGNALS = { tolong: 'Tolong!', sini: 'Ke sini!', mundur: 'Mundur!', serang: 'Serang!', tunggu: 'Tunggu!', siap: 'Siap!' };
export const CHAT_MAX = 60;

export const xpFor = (level) => Math.round(12 * level ** 1.45);
