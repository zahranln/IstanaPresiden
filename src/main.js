import { CLASSES, ELITES, ITEMS, LAST_DEPTH, MONSTERS, OFFERS, PERKS, TRAITS, floorInfo, offerPrice, xpFor } from './data.js';
import { T, at } from './map.js';
import { nextTip } from './tips.js';
import { KI_MAX, act, delve, exploreTarget, isStack, itemName, monsterAt, newGame, offerable, restore, score, seenMonsters, stairs, stats, stepTo } from './game.js';
import { Renderer, drawTitle } from './render.js';
import { sprite } from './sprites.js';
import { ACHIEVEMENTS, newlyEarned, readTotals } from './achievements.js';
import { playEvents, setMusic, sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(`goa-siluman:${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`goa-siluman:${k}`, v); } catch { /* penyimpanan diblokir: game tetap jalan */ } },
  del(k) { try { localStorage.removeItem(`goa-siluman:${k}`); } catch { /* sama */ } },
};

let g = null, cls = store.get('cls') || 'pendekar', auto = null, lastStep = 0;
let totals = readTotals(store.get('totals'));
if (!CLASSES[cls]) cls = 'pendekar';
sound.on = store.get('mute') !== '1';
sound.music = store.get('music') !== '0';
const view = new Renderer($('view'));

/** Buat elemen: el('p', { class: 'x', onclick }, 'teks', anak...). Teks selalu aman dari HTML. */
function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node[k] = v; else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.filter((k) => k != null));
  return node;
}
const icon = (k) => {
  const src = sprite(k), c = el('canvas', { 'aria-hidden': 'true' });
  c.width = c.height = Math.max(src.width, src.height);
  c.getContext('2d').drawImage(src, (c.width - src.width) >> 1, c.height - src.height);
  return c;
};

// ---------------------------------------------------------------- layar judul

function showTitle() {
  auto = null;
  setMusic(null);
  $('game').hidden = true;
  $('title').hidden = false;
  const saved = restore(store.get('save'));
  $('btn-continue').hidden = !saved;
  $('btn-new').className = saved ? '' : 'main';
  if (saved) $('btn-continue').textContent = `Lanjutkan (${CLASSES[saved.p.cls].name}, lantai ${saved.depth})`;
  $('classes').replaceChildren(...Object.entries(CLASSES).map(([k, c]) => el('button', {
    role: 'radio', 'aria-checked': String(k === cls), id: `cls-${k}`,
    onclick() { cls = k; store.set('cls', k); showTitle(); $(`cls-${k}`).focus(); },
  }, icon(k), el('b', {}, c.name), el('span', {}, c.blurb))));
  $('note').textContent = `${CLASSES[cls].ability.name}: ${CLASSES[cls].ability.desc} Pamungkas ${CLASSES[cls].ultimate.name}: ${CLASSES[cls].ultimate.desc}`;
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function begin(game) {
  g = game;
  view.reset();
  $('title').hidden = true;
  $('game').hidden = false;
  refresh();
  tune();
  tip();
  if (g.perks) perkPanel();
}
const tune = () => setMusic(g.over ? null : boss() ? 'tahta' : floorInfo(g.depth).theme);
const start = (daily) => begin(newGame({ cls, daily, seed: daily ? `harian-${today()}` : `${Date.now()}-${Math.random()}` }));

function confirmNew(daily) {
  if (!restore(store.get('save'))) return start(daily);
  open('Mulai dari awal?', el('p', {}, 'Petualangan yang tersimpan akan hilang.'),
    el('div', { class: 'row' }, el('button', { class: 'main', onclick() { close(); start(daily); } }, 'Mulai baru'), el('button', { onclick: close }, 'Batal')));
}

$('btn-new').onclick = () => confirmNew(false);
$('btn-daily').onclick = () => confirmNew(true);
$('btn-continue').onclick = () => { const saved = restore(store.get('save')); if (saved) begin(saved); else showTitle(); };
$('btn-scores').onclick = scorePanel;
$('btn-prizes').onclick = prizePanel;
$('btn-help').onclick = helpPanel;

// ---------------------------------------------------------------- satu aksi

function run(action) {
  if (!g || g.over) return false;
  const known = new Set(seenMonsters(g).map((m) => m.id)), hp = g.p.hp, depth = g.depth;
  const spent = act(g, action);
  view.push(g.events, performance.now());
  playEvents(g.events);
  if (g.events.some((e) => e.t === 'shop')) { auto = null; shopPanel(); }
  if (g.events.some((e) => e.t === 'spot')) auto = null;
  if (g.events.some((e) => e.t === 'altar')) { auto = null; altarPanel(); }
  award();
  tune();
  tip();
  // Jalan otomatis berhenti begitu ada yang perlu diperhatikan.
  if (g.p.hp < hp || g.depth !== depth || g.perks || g.over || seenMonsters(g).some((m) => !known.has(m.id))) auto = null;
  if (g.over) finish(); else store.set('save', JSON.stringify(g));
  if (g.perks) setTimeout(perkPanel, 350);
  refresh();
  return spent;
}

function award() {
  const fresh = newlyEarned(g, totals);
  if (!fresh.length) return;
  totals.have.push(...fresh);
  store.set('totals', JSON.stringify(totals));
  playEvents([{ t: 'prize' }]);
  const box = el('div', {}, el('b', {}, 'Prasasti baru'), ...fresh.map((k) => el('span', {}, ACHIEVEMENTS[k].name)));
  $('toast').replaceChildren(box);
  setTimeout(() => box.remove(), 4200);
}

// Petunjuk pemula: tiap petunjuk hanya muncul sekali seumur hidup.
const tipsSeen = new Set((store.get('tips') || '').split(','));
let tipUntil = 0;
function tip() {
  const box = $('tip');
  if (g.over) { box.hidden = true; return; }
  if (!box.hidden && g.turn < tipUntil) return;
  const next = nextTip(g, tipsSeen);
  box.hidden = !next;
  if (!next) return;
  box.textContent = next.text;
  tipsSeen.add(next.id);
  store.set('tips', [...tipsSeen].filter(Boolean).join(','));
  tipUntil = g.turn + 10;
}
$('tip').onclick = () => { $('tip').hidden = true; };

const threat = () => seenMonsters(g).some((m) => m.awake && !m.loot);

function explore() {
  if (auto) { auto = null; return; }
  if (threat()) return hint('Ada musuh di dekatmu.');
  if (!exploreTarget(g)) return hint(stairs(g) ? 'Lantai ini sudah habis dijelajahi. Pakai Tangga.' : 'Tidak ada lagi yang bisa dicapai.');
  auto = { kind: 'explore' };
}

function useStairs() {
  if (g.tiles[at(g.p.x, g.p.y)] === T.STAIRS) return run({ type: 'descend' });
  const s = stairs(g);
  if (!s) return hint(g.depth === LAST_DEPTH ? 'Ini lantai terakhir.' : 'Tangga belum ditemukan.');
  walk(...s);
}

function walk(x, y) {
  if (threat()) { const s = stepTo(g, x, y); if (s) run({ type: 'move', dx: s[0], dy: s[1] }); return; }
  auto = { kind: 'walk', x, y };
}

function autoStep() {
  const goal = auto.kind === 'walk' ? [auto.x, auto.y] : (auto.goal && isGoal(auto.goal) ? auto.goal : (auto.goal = exploreTarget(g)));
  const s = goal && stepTo(g, ...goal);
  if (!s) { auto = null; return; }
  if (monsterAt(g, g.p.x + s[0], g.p.y + s[1])) { auto = null; return hint('Jalannya terhalang.'); }
  if (!run({ type: 'move', dx: s[0], dy: s[1] })) auto = null;
}
// Tujuan jelajah tetap dipakai selama masih berguna, supaya langkahnya tidak bolak-balik.
function isGoal([x, y]) {
  if (g.p.x === x && g.p.y === y) return false;
  if (g.items.some((i) => i.x === x && i.y === y && !i.left) || g.props.some((p) => p.x === x && p.y === y)) return true;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!g.explored[at(x + i, y + j)]) return true;
  return false;
}

function hint(text) {
  auto = null;
  $('log').append(el('p', { class: 'new' }, text));
  while ($('log').children.length > 5) $('log').firstChild.remove();
}

function finish() {
  store.del('save');
  const list = scores();
  list.push({ s: score(g), cls: g.p.cls, depth: g.depth, win: g.over.win, by: g.over.by, daily: g.daily, day: today(), deep: !!g.endless });
  list.sort((a, b) => b.s - a.s);
  store.set('scores', JSON.stringify(list.slice(0, 10)));
  totals.kills += g.kills - (g.banked || 0);
  g.banked = g.kills;
  if (g.over.win && !totals.wins.includes(g.p.cls)) totals.wins.push(g.p.cls);
  store.set('totals', JSON.stringify(totals));
  setTimeout(endPanel, 900);
}
function scores() { try { const l = JSON.parse(store.get('scores')); return Array.isArray(l) ? l : []; } catch { return []; } }

// ---------------------------------------------------------------- HUD

const boss = () => g.monsters.find((m) => MONSTERS[m.k].boss && m.awake);

function refresh() {
  const { p } = g, s = stats(g), need = xpFor(p.level);
  const bar = (id, part, text) => { $(id).querySelector('i').style.width = `${Math.min(100, part * 100)}%`; $(id).querySelector('b').textContent = text; };
  bar('hp', p.hp / p.maxhp, `${p.hp} / ${p.maxhp}`);
  bar('xp', p.xp / need, `Level ${p.level}`);
  $('facts').replaceChildren(`Lantai ${g.depth}, ${floorInfo(g.depth).name} `, el('br'), el('em', {}, `${p.gold} kepeng`));
  $('status').replaceChildren(...[p.fury && el('span', {}, `Amuk ${p.fury}`), p.poison && el('span', { class: 'bad' }, `Racun ${p.poison}`), p.hidden && el('span', {}, `Tak terlihat ${p.hidden}`), g.ally && el('span', {}, `Macan ${g.ally.hp}/${g.ally.maxhp}`)].filter(Boolean));
  const a = $('act-ability');
  a.querySelector('b').textContent = CLASSES[p.cls].ability.name + (p.cd ? ` (${p.cd})` : '');
  a.style.setProperty('--cd', `${Math.min(100, (p.cd / s.cdMax) * 100)}%`);
  a.className = p.cd ? '' : 'main';
  const u = $('act-ultimate');
  u.querySelector('b').textContent = CLASSES[p.cls].ultimate.name;
  u.style.setProperty('--ki', `${(p.ki / KI_MAX) * 100}%`);
  u.className = p.ki >= KI_MAX ? 'ready' : '';
  const onStairs = g.tiles[at(p.x, p.y)] === T.STAIRS;
  $('act-stairs').querySelector('b').textContent = onStairs ? 'Turun' : 'Tangga';
  $('act-stairs').className = onStairs ? 'main' : '';
  $('act-stairs').disabled = !stairs(g);
  $('log').replaceChildren(...g.log.slice(-3).map((l) => el('p', { class: `${l.kind}${l.turn >= g.turn - 1 ? ' new' : ''}` }, l.text)));
  const b = boss();
  $('boss').hidden = !b;
  if (b) {
    $('boss').firstElementChild.textContent = MONSTERS[b.k].name;
    $('boss').querySelector('i').style.width = `${(b.hp / b.maxhp) * 100}%`;
  }
  view.minimap($('minimap'), g);
}

// ---------------------------------------------------------------- panel

const panel = $('panel');
let locked = false;
function open(title, ...kids) {
  auto = null;
  locked = false;
  $('panel-title').textContent = title;
  $('panel-body').replaceChildren(...kids.filter((k) => k != null));
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function close() { panel.close(); }
panel.addEventListener('cancel', (e) => { if (locked) e.preventDefault(); });
panel.addEventListener('click', (e) => { if (e.target === panel && !locked) close(); });
const closeRow = (label = 'Tutup') => el('div', { class: 'row' }, el('button', { onclick: close }, label));

function describe(i) {
  const d = ITEMS[i.k];
  if (d.desc) return d.desc;
  const bits = [], pct = (n) => `+${Math.round(n * 100)}%`;
  if (d.atk) bits.push(`Serangan +${d.atk + i.plus}`);
  if (d.def) bits.push(`Pertahanan +${d.def + i.plus}`);
  if (d.crit) bits.push(`kritis ${pct(d.crit)}`);
  if (d.dodge) bits.push(`menghindar ${pct(d.dodge)}`);
  if (d.power) bits.push(`kekuatan jurus ${pct(d.power)}`);
  return `${bits.join(', ')}.${d.trait ? ` ${TRAITS[d.trait]}` : ''}`;
}
const itemRow = (i, ...buttons) => el('div', { class: 'item' }, icon(i.k), el('div', {}, el('b', {}, itemName(i) + (i.n > 1 ? ` ×${i.n}` : '')), el('span', {}, describe(i))), buttons.length ? el('div', { class: 'do' }, ...buttons) : null);

function bagPanel() {
  const { p } = g, s = stats(g), pct = (n) => `${Math.round(n * 100)}%`;
  const fig = (n, label) => el('div', {}, el('b', {}, n), label);
  const go = (type, i) => () => { close(); run({ type, i }); };
  open('Tas',
    el('div', { class: 'figures' }, fig(s.atk, 'Serangan'), fig(s.def, 'Pertahanan'), fig(pct(s.crit), 'Kritis'), fig(pct(s.dodge), 'Menghindar'), fig(pct(s.power), 'Kekuatan jurus')),
    el('h3', {}, 'Jurus'), ...[CLASSES[p.cls].ability, CLASSES[p.cls].ultimate].map((a) => el('p', {}, el('b', {}, a.name), `. ${a.desc}`)),
    el('h3', {}, 'Dipakai'), ...[p.weapon, p.armor, p.charm].filter(Boolean).map((i) => itemRow(i)),
    el('h3', {}, `Isi tas (${p.bag.length} dari 12)`),
    ...(p.bag.length ? p.bag.map((i, n) => itemRow(i, el('button', { onclick: go('use', n) }, isStack(i) ? 'Gunakan' : 'Pakai'), el('button', { onclick: go('drop', n) }, 'Buang'))) : [el('p', {}, 'Kosong.')]),
    closeRow());
}

function shopPanel() {
  open('Warung Mbok', el('p', {}, g.shop.length ? 'Mbok tidak pernah menjelaskan kenapa ia berjualan di sini.' : 'Dagangan Mbok sudah habis.'),
    el('p', {}, `Kamu punya ${g.p.gold} kepeng.`),
    ...g.shop.map((i, n) => itemRow(i, el('button', { disabled: g.p.gold < i.price, onclick() { run({ type: 'buy', i: n }); shopPanel(); } }, `${i.price} kepeng`))),
    closeRow('Pamit'));
}

function altarPanel() {
  const altar = g.props.find((p) => p.k === 'sesajen');
  if (altar.used) return open('Altar sesajen', el('p', {}, 'Altar ini sudah dingin.'), closeRow());
  open('Altar sesajen', el('p', {}, 'Dupa menyala sendiri. Hanya satu persembahan yang diterima.'),
    ...Object.entries(OFFERS).map(([k, o]) => el('button', { class: 'pick', disabled: !offerable(g, k), onclick() { close(); run({ type: 'offer', k }); } },
      el('b', {}, k === 'kepeng' ? `${o.name} (${offerPrice(g.depth)})` : o.name), el('span', {}, o.desc))),
    closeRow('Pergi saja'));
}

function prizePanel() {
  open(`Prasasti (${totals.have.filter((k) => ACHIEVEMENTS[k]).length} dari ${Object.keys(ACHIEVEMENTS).length})`,
    ...Object.entries(ACHIEVEMENTS).map(([k, a]) => el('div', { class: `item prize${totals.have.includes(k) ? ' got' : ''}` }, icon('mustika'),
      el('div', {}, el('b', {}, a.name), el('span', {}, totals.have.includes(k) ? `${a.desc} Sudah didapat.` : a.desc)))),
    el('p', {}, `Siluman tumbang sepanjang masa: ${totals.kills}.`), closeRow());
}

function perkPanel() {
  if (!g?.perks) return;
  open('Pilih satu ilmu', ...g.perks.map((k) => el('button', { class: 'pick', onclick() { close(); run({ type: 'perk', k }); } }, el('b', {}, PERKS[k].name), el('span', {}, PERKS[k].desc))));
  locked = true;
}

function endPanel() {
  const fig = (n, label) => el('div', {}, el('b', {}, n), label);
  const { win } = g.over, done = g;
  open(win ? 'Desa selamat!' : 'Kamu gugur',
    el('p', {}, g.over.win ? `${CLASSES[g.p.cls].name} pulang membawa mustika${g.saved ? ` bersama ${g.saved} warga yang ia bebaskan` : ''}. Buto Ijo tinggal cerita.` : `${CLASSES[g.p.cls].name} tumbang karena ${g.over.by} di lantai ${g.depth}, ${floorInfo(g.depth).name}.`),
    el('div', { class: 'figures' }, fig(score(g), 'Skor'), fig(g.kills, 'Siluman tumbang'), fig(g.p.level, 'Level'), fig(g.saved, 'Warga bebas'), fig(g.turn, 'Giliran')),
    win ? el('p', {}, 'Di balik singgasana ada celah yang menurun. Kamu bisa terus ke Goa Tanpa Dasar dengan semua bekalmu, sejauh yang kamu sanggup. Skor kemenanganmu sudah tercatat.') : null,
    el('div', { class: 'row' }, win ? el('button', { class: 'main', onclick() { close(); deeper(); } }, 'Terus turun') : null, el('button', { class: win ? '' : 'main', onclick() { close(); start(false); } }, 'Main lagi'), el('button', { onclick(e) { copyResult(done, e.currentTarget); } }, 'Salin hasil'), el('button', { onclick() { close(); showTitle(); } }, 'Layar judul')));
  locked = true;
}

async function copyResult(run, button) {
  const text = [
    run.daily ? `Goa Siluman, tantangan harian ${run.seed.replace('harian-', '')}` : 'Goa Siluman',
    `${CLASSES[run.p.cls].name}: ${run.over.win ? 'membawa pulang mustika' : `gugur di lantai ${run.depth} karena ${run.over.by}`}`,
    `Skor ${score(run)}, level ${run.p.level}, ${run.kills} siluman, ${run.saved} warga bebas, ${run.turn} giliran`,
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Tersalin';
  } catch {
    // Clipboard diblokir: tampilkan teksnya supaya bisa disalin sendiri.
    const area = el('textarea', { rows: 4, readonly: true, 'aria-label': 'Hasil permainan' });
    area.value = text;
    button.closest('.row').after(area);
    area.select();
    button.disabled = true;
  }
}

function deeper() {
  delve(g);
  view.reset();
  playEvents([{ t: 'floor' }]);
  store.set('save', JSON.stringify(g));
  award();
  refresh();
  tune();
}

function scorePanel() {
  const list = scores();
  open('Rekor', ...(list.length ? list.map((r) => el('div', { class: 'item' }, icon(CLASSES[r.cls] ? r.cls : 'pendekar'),
    el('div', {}, el('b', {}, String(r.s)), el('span', {}, `${r.win ? 'Menang' : r.deep ? `Goa Tanpa Dasar sampai lantai ${r.depth}` : `Gugur di lantai ${r.depth} karena ${r.by}`}, ${r.day}${r.daily ? ', tantangan harian' : ''}`)))) : [el('p', {}, 'Belum ada rekor. Selesaikan satu petualangan dulu.')]), closeRow());
}

function helpPanel() {
  const keys = [['Ketuk peta', 'Jalan ke sana, atau serang musuh di sebelahmu'], ['Ketuk musuh jauh', 'Panah atau bola api, kalau jurusnya siap'], ['Panah, WASD', 'Jalan dan menyerang'], ['Q E Z C, numpad', 'Jalan diagonal'], ['F', 'Pakai jurus'], ['R', 'Jurus pamungkas, kalau sudah penuh'], ['X', 'Jelajah otomatis'], ['Spasi', 'Tunggu satu giliran'], ['Enter', 'Pergi ke tangga, lalu turun'], ['I', 'Buka tas'], ['1 sampai 9', 'Gunakan isi tas']];
  open('Cara main',
    el('p', {}, 'Musuh hanya bergerak kalau kamu bergerak, jadi pikirkan tiap langkah.'),
    el('div', { class: 'keys' }, ...keys.flatMap(([k, v]) => [el('b', {}, k), el('span', {}, v)])),
    el('h3', {}, 'Supaya umur panjang'),
    el('p', {}, 'Menunggu hanya memulihkan setengah nyawa. Sisanya dari jamu dan naik level.'),
    el('p', {}, 'Musuh yang tidur kena serangan kritis. Lorong sempit mencegahmu dikepung.'),
    el('p', {}, `Siluman berpendar adalah siluman pilihan dan selalu menjatuhkan barang. ${Object.values(ELITES).map((e) => `${e.name}: ${e.desc}`).join('. ')}.`),
    el('h3', {}, 'Penghuni goa'), ...Object.entries(MONSTERS).map(([k, m]) => el('div', { class: 'item' }, icon(k), el('div', {}, el('b', {}, m.name), el('span', {}, m.desc)))),
    closeRow());
}

function menuPanel() {
  open('Menu', ...[
    ['Lanjut main', close], ['Cara main', helpPanel], ['Prasasti', prizePanel],
    [`Suara: ${sound.on ? 'nyala' : 'mati'}`, () => { sound.on = !sound.on; store.set('mute', sound.on ? '0' : '1'); tune(); menuPanel(); }],
    [`Musik: ${sound.music ? 'nyala' : 'mati'}`, () => { sound.music = !sound.music; store.set('music', sound.music ? '1' : '0'); tune(); menuPanel(); }],
    ['Simpan dan keluar', () => { close(); showTitle(); }],
  ].map(([t, onclick]) => el('button', { class: 'pick', onclick }, t)));
}

// ---------------------------------------------------------------- masukan

$('act-ability').onclick = () => { auto = null; run({ type: 'ability' }); };
$('act-ultimate').onclick = () => { auto = null; run({ type: 'ultimate' }); };
$('act-explore').onclick = explore;
$('act-wait').onclick = () => { auto = null; run({ type: 'wait' }); };
$('act-stairs').onclick = useStairs;
$('act-bag').onclick = bagPanel;
$('btn-menu').onclick = menuPanel;

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  KeyQ: [-1, -1], KeyE: [1, -1], KeyZ: [-1, 1], KeyC: [1, 1], Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};
const KEYS = { KeyF: () => run({ type: 'ability' }), KeyR: () => run({ type: 'ultimate' }), KeyX: explore, Space: () => run({ type: 'wait' }), Numpad5: () => run({ type: 'wait' }), Enter: useStairs, KeyI: bagPanel, Escape: menuPanel };
let lastKey = 0;
addEventListener('keydown', (e) => {
  if (panel.open || $('game').hidden || !g || g.over || e.ctrlKey || e.metaKey || e.altKey) return;
  // Tombol yang sedang difokus dengan Tab tetap bisa ditekan lewat Enter dan Spasi.
  if (e.target.matches?.('button:focus-visible') && (e.code === 'Enter' || e.code === 'Space')) return;
  const move = MOVES[e.code], digit = /^Digit([1-9])$/.exec(e.code);
  if (!move && !digit && !KEYS[e.code]) return;
  e.preventDefault();
  if (e.repeat && (!move || performance.now() - lastKey < 90)) return;
  lastKey = performance.now();
  if (e.code !== 'KeyX') auto = null;
  if (move) run({ type: 'move', dx: move[0], dy: move[1] });
  else if (digit) run({ type: 'use', i: digit[1] - 1 });
  else KEYS[e.code]();
});

$('view').addEventListener('pointermove', (e) => { view.hover = e.pointerType === 'mouse' && g ? view.pick(e.offsetX, e.offsetY) : null; });
$('view').addEventListener('pointerleave', () => { view.hover = null; });
$('view').addEventListener('pointerdown', (e) => {
  if (!g || g.over || e.button) return;
  document.activeElement?.blur?.();
  if (auto) { auto = null; return; }
  const [x, y] = view.pick(e.offsetX, e.offsetY), dx = x - g.p.x, dy = y - g.p.y;
  if (!dx && !dy) return void (g.tiles[at(x, y)] === T.STAIRS ? useStairs() : run({ type: 'wait' }));
  if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) return void run({ type: 'move', dx, dy });
  const m = seenMonsters(g).find((o) => o.x === x && o.y === y);
  if (m && !g.p.cd && CLASSES[g.p.cls].ability.kind.match(/fire|arrow/)) return void run({ type: 'ability', x, y });
  walk(x, y);
});

// ---------------------------------------------------------------- putaran utama

function frame(now) {
  requestAnimationFrame(frame);
  if (!$('title').hidden) return drawTitle($('scene'), now, cls);
  if (!g) return;
  if (auto && !panel.open && now - lastStep > 65) { lastStep = now; autoStep(); }
  view.draw(g, now);
}

showTitle();
requestAnimationFrame(frame);
