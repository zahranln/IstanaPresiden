// Pixel art sebagai teks. Baris selebar setengah dicerminkan otomatis;
// `add` menimpa piksel tertentu supaya sosoknya tidak simetris penuh.
export const INK = {
  k: '#150d12', w: '#f4ead2', g: '#9a958a', d: '#4d4853', D: '#2e2a35', r: '#de4a32', R: '#8e2424',
  s: '#dc9f70', S: '#a96c47', b: '#7a4a2c', B: '#45291a', y: '#f2bd42', Y: '#b57a22', e: '#84c552',
  E: '#417d38', f: '#24502b', u: '#5b9fc4', U: '#2c5578', p: '#d58aa6', m: '#80508f', c: '#b5e8e0', o: '#f08333',
};

const half = (rows, add = []) => ({ rows: rows.map((r) => r + [...r].reverse().join('')), add });
const full = (rows) => ({ rows, add: [] });

export const SPRITES = {
  pendekar: half([
    '...kkk', '..krrr', '.krRRR', '..ksss', '..ksks', '.kksss', 'kDDDss', 'ksDDDs', 'ksRrrr', '.kkDDD', '..kDDk', '..kkk.',
  ], [[11, 2, 'k'], [11, 3, 'w'], [11, 4, 'w'], [11, 5, 'w'], [11, 6, 'g'], [11, 7, 'b'], [10, 7, 's'], [11, 8, 'b'], [1, 3, 'r'], [0, 4, 'r']]),
  dukun: half([
    '...kkk', '..kwww', '.kwwgw', '..ksss', '..ksks', '..kwww', '.kUuww', 'kUUUuw', 'ksUUUU', '.kUUUU', '.kUuUU', '.kkkkk',
  ], [[11, 1, 'o'], [11, 2, 'y'], [10, 2, 'o'], [11, 3, 'b'], [11, 4, 'b'], [11, 5, 'b'], [11, 6, 'b'], [11, 7, 'b'], [10, 8, 's'], [11, 8, 'b'], [11, 9, 'b'], [11, 10, 'b']]),
  pemburu: half([
    '...kkk', '..kEEE', '.kEEEE', '.kfsss', '..ksks', '..kfss', '.kEEEf', 'kEEbEE', 'ksEEbE', '.kBBBB', '..kbbk', '..kkk.',
  ], [[10, 3, 'b'], [11, 4, 'b'], [11, 5, 'b'], [11, 6, 'b'], [11, 7, 'b'], [11, 8, 'b'], [10, 9, 'b'], [10, 4, 'w'], [10, 5, 'w'], [10, 6, 'w'], [10, 8, 's']]),

  pawang: half([
    '...kkk', '..kDDD', '.kyyyy', '..ksss', '..ksks', '..ksss', '.kssyy', 'ksSysS', 'ksoooo', '.kokok', '..kssk', '..kkk.',
  ], [[4, 6, 'o'], [7, 6, 'o'], [11, 4, 'b'], [11, 5, 'b'], [11, 6, 'b'], [10, 7, 's']]),
  macan: full([
    '............', '............', '.kk..kk.....', 'kokkkkok..kk', 'kooooook.kok', 'kwkookwk..kk', 'kooppooookok', '.kwkkwokook.', '.kkwwkookok.', '..kookokook.', '..kwkkkkwk..', '..kkk..kkk..',
  ]),
  ular: full([
    '............', '............', '..kkkk......', '.kwDDDk.....', 'rkDrDDDk....', '.kDDDwwk....', '..kkkDDk....', '...kwwk..kk.', '..kDDk.kkDDk', '.kwwk.kwwkwk', '.kDDDwDDwwk.', '..kkkkkkkk..',
  ]),
  blorong: half([
    '...k...y', '..kyk.ky', '..kyyyyr', '.kDDDDDD', '.kDDssss', 'kDDskrss', 'kDDsssss', 'kDkkssRR', '.kD.ksss', '.kssyyyy', 'ksSkyyry', 'ks.kEyyy', '.k.kEeye', '..kEeEye', '.kEeEyey', 'kEeEyyey', 'kEEeeEEe', '.kkkkkkk',
  ]),

  tikus: full([
    '............', '............', '............', '..kk........', '.kppkkk.....', '.kpdddddk...', 'kdddddddkk..', 'krdddddddgk.', 'pddddddddgkp', '.kkddkkdgk.p', '..pk..pk..pp', '............',
  ]),
  tuyul: half([
    '............'.slice(6), '..kkkk', '.kwwww', 'kpwwww', '.kwrkw', '.kwwww', '..kwkk', '...kww', '..kwww', '.kwwww', '..kwyy', '..kwkk',
  ], [[4, 4, 'r'], [7, 4, 'r']]),
  celeng: full([
    '............', '............', '...k.k.k.k..', '..kBkBkBkBk.', '.kBbbbbbbBBk', 'kBbbbbbbbbbk', 'krbbbbbbbbBk', 'pbbbbbbbbbBk', 'pbbwbbbbbbBk', '.kwkbbbbbBk.', '..kBk.kkBk..', '..kk...kkk..',
  ]),
  jenglot: half([
    '..kkkk', '.kDDDD', 'kDDDDD', 'kDBbbb', 'kDbrbb', 'kDbbbb', 'kDkwkw', 'kD.kbb', 'kDkbkb', 'k.kbbk', '..kkbk', '...kk.',
  ]),
  pocong: half([
    '...kkw', '....kw', '...kww', '..kwDD', '.kwDrD', '.kwDDD', '.kwwgg', '.kgwww', '.kwwww', '.kwggg', '..kwww', '...kkk',
  ]),
  kuyang: half([
    '..kkkk', '.kDDDD', 'kDDDDD', 'kDpwww', 'kDwkrw', 'kDwwww', 'kD.wRR', 'k..krr', '...krR', '....kr', '...rRr', '....r.',
  ]),
  kunti: half([
    '...kkk', '..kDDD', '.kDDDD', '.kDDcc', 'kDDckc', 'kDDccR', 'kDDkcc', 'kDwwww', '.wwwww', '.cwwgw', '..cwww', '...c.w',
  ]),
  leak: half([
    'k.kyyy', 'kkyRRy', 'kwrrrr', 'wwryyr', 'kwryky', 'wwrrrr', 'kwrwww', 'kwwrRR', '.wkwrr', '.kkkrr', '..k.kr', '....kr',
  ]),
  genderuwo: half([
    '...kkkk', '..kBBBB', '.kBBBBB', '.kBbbbb', '.kBbrrb', 'kkBbbbb', 'kBBBwRR', 'kBBBBBB', 'kBBbBBB', 'kBBbbBB', 'kbkBBBB', '.kkBBBB', '..kBBkk', '..kkkk.',
  ]),
  buto: half([
    'kk...kkkk', 'kwk.kDDDD', '.kwkDDDDD', '..kkeeeee', '..keerree', '..kewrkee', 'k.keeeeEE', 'ykkeEwRRR', '.kkkewwRR', '.keeeEEEE', 'keeeeeyyy', 'kEekeeeee', 'kEekeeeEe', 'keekRrrrr', '.kkkrRrRr', '...keeEkk', '..keeEk..', '..kkkkk..',
  ]),

  mbok: half([
    '...kkk', '..kggg', '.kgggg', '..ksss', '..ksks', '..ksss', '.kmmsm', 'kmpmmm', 'ksmmpm', 'kbbbbb', 'kBbBbB', 'kkkkkk',
  ], [[4, 9, 'e'], [6, 9, 'r'], [8, 9, 'y']]),
  sesajen: half([
    '..o..w', '..y...', '..k..w', '.kwk.k', '.kwkkr', '.kwkry', 'kkkkee', 'kggggg', 'kddddd', '.kgdgg', '.kgggd', 'kkkkkk',
  ]),
  warga: half([
    '......', '...kkk', '..kbbb', '..kbbb', '..ksss', '..ksks', '..ksSS', '.kUUuu', '.kyyYy', '.kUUuu', '.kYyyy', '.kkkkk',
  ]),
  peti: half([
    '......', '......', '..kkkk', '.kbbbb', 'kYbbbb', 'kYBBBB', 'kyyyyw', 'kYbbbk', 'kYbbbb', 'kYBBBB', '.kkkkk', '......',
  ]),
  mustika: half([
    '......', '...kkk', '..kccc', '.kcwwc', 'kcwcuu', 'kccuuu', 'kcuuuU', '.kuuUU', '..kUUU', '.kyyyy', 'kYYYYY', '.kkkkk',
  ]),
  kepeng: full([
    '............', '............', '............', '............', '.....kkk....', '....kyyyk...', '..kkyYkYyk..', '.kyyykkkyk..', 'kyYkYyyyk...', 'kyyyyykkk...', '.kkkkk......', '............',
  ]),
  jamu: half([
    '......', '....kk', '....kb', '....kb', '...kkw', '..kwrr', '.kwrrr', '.krrrR', '.krrRR', '..kRRR', '...kkk', '......',
  ]),
  sakti: half([
    '......', '....kk', '....kb', '...kkb', '..kwyy', '.kwyyy', 'kwyyyy', 'kyyyYY', 'kyyYYY', '.kYYYY', '..kkkk', '......',
  ]),
  airsuci: half([
    '......', '....kk', '....kw', '....kw', '...kkw', '...kcu', '..kcuu', '..kcuu', '..kuuU', '..kUUU', '...kkk', '......',
  ]),
  kemenyan: half([
    '....w.', '.....w', '....w.', '.....w', '......', '.kkkkk', 'kboboo', 'kbbbbb', '.kBbbb', '..kBBB', '..kkkk', '......',
  ]),
  halimun: full([
    '............', '.kkkkkkkkk..', 'kwwwwwwwwwk.', 'kgkkkkkkwwk.', '.kwmmwmwwk..', '.kwwwwwwwk..', '.kwmwmmwwk..', '.kwwwwwwwk..', '.kwmmmwwwkk.', 'kwwwwwwwwwwk', '.kkkkkkkkkk.', '............',
  ]),
  loncat: full([
    '............', '.kkkkkkkkk..', 'kwwwwwwwwwk.', 'kgkkkkkkwwk.', '.kwuuwuwwk..', '.kwwwwwwwk..', '.kwuwuuwwk..', '.kwwwwwwwk..', '.kwuuuwwwkk.', 'kwwwwwwwwwwk', '.kkkkkkkkkk.', '............',
  ]),
  peta: full([
    '............', '............', 'kkkkkkkkkkkk', 'kyyyyyyyyyyk', 'kyBByyByyRyk', 'kyyyBByByyyk', 'kYYYYYYYYYYk', 'kyByyBByyByk', 'kyyBByyBByyk', 'kkkkkkkkkkkk', '............', '............',
  ]),
  asah: full([
    '............', '............', '......kkkk..', '....kkggwwk.', '..kkgggggdk.', '.kggggggddk.', 'kggggggddk..', 'kgggggddk...', 'kdddddkk....', '.kkkkk......', '............', '............',
  ]),
  benang: half([
    '......', '..kkkk', '..kbbb', '...krr', '..krro', '..kyyo', '..keey', '..kuuc', '...kmm', '..kbbb', '..kkkk', '......',
  ]),
  jimat: half([
    '..kk..', '.k..kk', '.k....', '..k...', '...k.k', '...kkk', '..kxxx', '..kxxw', '..kxxx', '..kxxx', '...kkk', '......',
  ]),
  bilah: full([ // golok, pisau
    '..........k.', '.........kwk', '........kwwk', '.......kwwk.', '......kwgk..', '.....kwgk...', '....kwgk....', '..kkgk......', '..kbkk......', '.kbBk.......', 'kbBk........', '.kk.........',
  ]),
  keris: full([
    '..........kk', '.........kwk', '........kwk.', '........kgwk', '.......kwgk.', '......kwk...', '......kgwk..', '...k.kwgk...', '...kykgk....', '....kyk.....', '..kbkkyk....', '..kk........',
  ]),
  tombak: full([
    '........kkkk', '.......kgwwk', '.......kwwgk', '.......kggk.', '......kbkk..', '.....kbk....', '....kbk.....', '...kbk......', '..kbk.......', '.kbk........', 'kbk.........', 'kk..........',
  ]),
  kujang: full([
    '......kkkk..', '.....kwwwk..', '....kwgkk...', '...kwgk.....', '...kwwgk....', '...kwkwgk...', '....kwwgk...', '.....kwgk...', '....kbkk....', '...kbBk.....', '..kbBk......', '...kk.......',
  ]),
  tongkat: full([
    '........kkk.', '.......kxxxk', '.......kxwxk', '.......kxxxk', '.......kbkk.', '......kbk...', '.....kbk....', '....kbk.....', '...kbk......', '..kbk.......', '.kbk........', '..k.........',
  ]),
  gada: full([
    '.......kkkk.', '......kgwggk', '.....kgkggkk', '.....kggggdk', '.....kgkgkdk', '......kgddk.', '.....kbkkk..', '....kbk.....', '...kbk......', '..kyk.......', '.kbk........', '..k.........',
  ]),
  cambuk: full([
    '............', '....kkkkk...', '...kbbbbbk..', '..kbkkkkbbk.', '..kbk...kbk.', '...k..kkkbk.', '.....kbbbk..', '....kbkkk...', '...kYk......', '..kYk.......', '.kYk........', '..k.........',
  ]),
  baju: half([
    '......', '.kkk..', 'kxxxkk', 'kxxxxx', 'kxxxxX', 'kkkxxX', '..kxxX', '..kXxX', '..kxxX', '..kxxX', '..kkkk', '......',
  ]),
};

const TINT = {
  lurik: ['#a9714a', '#5a3423'], rompi: ['#8a5a34', '#4c2d1b'], sisik: ['#6fae8c', '#2f5e50'], antakusuma: ['#e2574a', '#f2bd42'],
  jdarah: ['#d23b32'], jangin: ['#a7e3dd'], jemas: ['#f2bd42'], japi: ['#f08333'], tongkat: ['#a96c47'], tkpusaka: ['#de4a32'],
};
const SHAPE = {
  golok: 'bilah', pisau: 'bilah', lurik: 'baju', rompi: 'baju', sisik: 'baju', antakusuma: 'baju',
  jdarah: 'jimat', jangin: 'jimat', jemas: 'jimat', japi: 'jimat', tkpusaka: 'tongkat',
};

const cache = new Map();
/** Kanvas kecil untuk satu sprite; `flash` membuat siluet satu warna. */
export function sprite(name, flash = '') {
  const key = name + flash;
  if (cache.has(key)) return cache.get(key);
  const { rows, add } = SPRITES[SHAPE[name] || name];
  const c = document.createElement('canvas');
  c.width = rows[0].length; c.height = rows.length;
  const ctx = c.getContext('2d');
  const dot = (x, y, ch) => {
    if (ch === '.') return;
    ctx.fillStyle = flash || (ch === 'x' ? TINT[name][0] : ch === 'X' ? TINT[name][1] : INK[ch]);
    ctx.fillRect(x, y, 1, 1);
  };
  rows.forEach((row, y) => [...row].forEach((ch, x) => dot(x, y, ch)));
  add.forEach((p) => dot(...p));
  cache.set(key, c);
  return c;
}
