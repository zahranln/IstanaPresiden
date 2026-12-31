import { BREATH, JAB, CHAT_MAX, CLASSES, ELITES, ITEMS, LAST_DEPTH, MONSTERS, OFFERS, PERKS, SIGNALS, TRAITS, floorInfo, offerPrice, xpFor } from './data.js';
import { T, at } from './map.js';
import { nextTip } from './tips.js';
import { KI_MAX, act, delve, exploreTarget, isStack, itemName, jabs, landJabs, monsterAt, newGame, passable, solidAt, offerable, restore, score, seenMonsters, skips, stairs, stats, stepTo } from './game.js';
import { STEP_MS, stride } from './stride.js';
import { CREW, Renderer, drawTitle } from './render.js';
import { Net, join, probe, savedTicket } from './net.js';
import { sprite } from './sprites.js';
import { ACHIEVEMENTS, newlyEarned, readTotals } from './achievements.js';
import { playEvents, setMusic, sound } from './audio.js';
import { startTrial, startVillage } from './coba.js';

const $ = (id) => document.getElementById(id);
// Awalan 'goa-siluman' dari nama lama dipertahankan supaya simpanan pemain tidak hilang.
const store = {
  get(k) { try { return localStorage.getItem(`goa-siluman:${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`goa-siluman:${k}`, v); } catch { /* penyimpanan diblokir: game tetap jalan */ } },
  del(k) { try { localStorage.removeItem(`goa-siluman:${k}`); } catch { /* sama */ } },
};

let g = null, cls = store.get('cls') || 'pendekar', auto = null, lastStep = 0, net = null;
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
  if (g.p.perks) perkPanel();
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
$('btn-coop').onclick = coopPanel;
$('btn-trial').onclick = () => startTrial({ el, open, close, panel, exit: showTitle });
$('btn-village').onclick = () => startVillage({ el, open, close, panel, exit: showTitle });

// ---------------------------------------------------------------- satu aksi

function run(action) {
  if (!g || g.over) return false;
  if (net) return ask(action);
  const before = snapshot();
  const spent = act(g, action);
  after(before);
  return spent;
}

const snapshot = () => ({ known: new Set(seenMonsters(g).map((m) => m.id)), hp: g.p.hp, depth: g.depth });
/** Kejadian milik jagoan ini. Di co-op, warung yang dibuka teman tidak ikut terbuka di sini. */
const mine = (t) => g.events.some((e) => e.t === t && (!net || e.who === g.p.id));

/** Tampilkan akibat dari keadaan terbaru. */
function after({ known, hp, depth }) {
  view.push(g.events, performance.now());
  playEvents(g.events);
  if (mine('shop')) { auto = null; shopPanel(); }
  if (mine('spot')) auto = null;
  if (mine('altar')) { auto = null; altarPanel(); }
  if (!net) award();
  tune();
  tip();
  // Jalan otomatis berhenti begitu ada yang perlu diperhatikan.
  if (g.p.hp < hp || g.depth !== depth || g.p.perks || g.over || seenMonsters(g).some((m) => !known.has(m.id))) auto = null;
  if (net) { if (g.over && !ended) { ended = true; setTimeout(crewEndPanel, 1200); } }
  else if (g.over) finish(); else store.set('save', JSON.stringify(g));
  if (g.p.perks) setTimeout(perkPanel, 350);
  refresh();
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
  if (g.over || g.p.down) { box.hidden = true; return; }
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
  if (g.items.some((i) => i.x === x && i.y === y && !skips(g, i)) || g.props.some((p) => p.x === x && p.y === y)) return true;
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
  bar('stamina', p.stamina / BREATH.max, 'Stamina');
  bar('xp', p.xp / need, `Level ${p.level}`);
  $('facts').replaceChildren(`Lantai ${g.depth}, ${floorInfo(g.depth).name} `, el('br'), el('em', {}, `${p.gold} kepeng`));
  $('status').replaceChildren(...[p.fury && el('span', {}, `Amuk ${p.fury}`), p.poison && el('span', { class: 'bad' }, `Racun ${p.poison}`), p.hidden && el('span', {}, `Tak terlihat ${p.hidden}`), g.p.ally && el('span', {}, `Macan ${g.p.ally.hp}/${g.p.ally.maxhp}`)].filter(Boolean));
  const a = $('act-ability');
  a.querySelector('b').textContent = CLASSES[p.cls].ability.name + (p.cd ? ` (${p.cd})` : '');
  a.style.setProperty('--cd', `${Math.min(100, (p.cd / s.cdMax) * 100)}%`);
  a.className = p.cd ? '' : 'main';
  $('act-roll').disabled = p.stamina < BREATH.roll;
  const u = $('act-ultimate');
  u.querySelector('b').textContent = CLASSES[p.cls].ultimate.name;
  u.style.setProperty('--ki', `${(p.ki / KI_MAX) * 100}%`);
  u.className = p.ki >= KI_MAX ? 'ready' : '';
  const onStairs = g.tiles[at(p.x, p.y)] === T.STAIRS;
  $('act-stairs').querySelector('b').textContent = onStairs ? 'Turun' : 'Tangga';
  $('act-stairs').className = onStairs ? 'main' : '';
  $('act-stairs').disabled = !stairs(g);
  $('log').replaceChildren(...g.log.slice(-3).map((l) => el('p', { class: `${l.kind}${l.turn >= g.turn - 1 ? ' new' : ''}` }, l.text)));
  partyRows();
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
let live = null; // panel terbuka yang perlu digambar ulang saat keadaan berubah
function open(title, ...kids) {
  auto = null;
  locked = false;
  live = null;
  held.clear();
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
  if (!g.shop) return close();
  open('Warung Mbok', el('p', {}, g.shop.length ? 'Mbok tidak pernah menjelaskan kenapa ia berjualan di sini.' : 'Dagangan Mbok sudah habis.'),
    el('p', {}, `Kamu punya ${g.p.gold} kepeng.`),
    ...g.shop.map((i, n) => itemRow(i, el('button', { disabled: g.p.gold < i.price, onclick() { run({ type: 'buy', i: n }); if (!net) shopPanel(); } }, `${i.price} kepeng`))),
    closeRow('Pamit'));
  live = shopPanel;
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

let perkShown = '';
function perkPanel() {
  if (!g?.p.perks) return;
  // Di co-op keadaan baru terus berdatangan; panel yang sama jangan dibuka dua kali.
  const key = `${g.p.level}:${g.p.perks}`;
  if (net && key === perkShown && panel.open) return;
  perkShown = key;
  open('Pilih satu ilmu', ...g.p.perks.map((k) => el('button', { class: 'pick', onclick() { close(); run({ type: 'perk', k }); } }, el('b', {}, PERKS[k].name), el('span', {}, PERKS[k].desc))));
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
    run.daily ? `IstanaPresiden, tantangan harian ${run.seed.replace('harian-', '')}` : 'IstanaPresiden',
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
  const keys = [['Ketuk peta', 'Jalan ke sana, atau serang musuh di sebelahmu'], ['Ketuk musuh jauh', 'Panah atau bola api, kalau jurusnya siap'], ['Panah, WASD', 'Tahan untuk jalan, arahkan ke musuh untuk menyerang'], ['Q E Z C, numpad', 'Jalan diagonal'], ['F', 'Pakai jurus'], ['R', 'Jurus pamungkas, kalau sudah penuh'], ['X', 'Jelajah otomatis'], ['Spasi', 'Berguling ke arah yang ditahan, atau menjauh dari musuh'], ['G', 'Tunggu satu giliran'], ['Enter', 'Pergi ke tangga, lalu turun'], ['I', 'Buka tas'], ['1 sampai 9', 'Gunakan isi tas'], ['T', 'Chat, saat main bareng'], ['V', 'Beri tanda cepat, saat main bareng']];
  open('Cara main',
    el('p', {}, 'Musuh hanya bergerak kalau kamu bergerak, jadi pikirkan tiap langkah.'),
    el('div', { class: 'keys' }, ...keys.flatMap(([k, v]) => [el('b', {}, k), el('span', {}, v)])),
    el('h3', {}, 'Supaya umur panjang'),
    el('p', {}, 'Menunggu hanya memulihkan setengah nyawa. Sisanya dari jamu dan naik level.'),
    el('p', {}, 'Musuh yang tidur kena serangan kritis. Lorong sempit mencegahmu dikepung.'),
    el('p', {}, `Siluman berpendar adalah siluman pilihan dan selalu menjatuhkan barang. ${Object.values(ELITES).map((e) => `${e.name}: ${e.desc}`).join('. ')}.`),
    el('h3', {}, 'Main bareng'),
    el('p', {}, 'Siluman bergerak setelah semua jagoan yang sedang bertarung selesai beraksi, paling lama sepuluh detik. Teman yang pingsan bisa dibangunkan dengan berjalan ke arahnya. Turun tangga harus bareng.'),
    el('h3', {}, 'Penghuni goa'), ...Object.entries(MONSTERS).map(([k, m]) => el('div', { class: 'item' }, icon(k), el('div', {}, el('b', {}, m.name), el('span', {}, m.desc)))),
    closeRow());
}

function menuPanel() {
  const leave = net ? ['Keluar dari regu', quitCrew] : ['Simpan dan keluar', () => { close(); showTitle(); }];
  open('Menu', ...[
    ['Lanjut main', close], ['Cara main', helpPanel], ['Prasasti', prizePanel],
    [`Suara: ${sound.on ? 'nyala' : 'mati'}`, () => { sound.on = !sound.on; store.set('mute', sound.on ? '0' : '1'); tune(); menuPanel(); }],
    [`Musik: ${sound.music ? 'nyala' : 'mati'}`, () => { sound.music = !sound.music; store.set('music', sound.music ? '1' : '0'); tune(); menuPanel(); }],
    leave,
  ].map(([t, onclick]) => el('button', { class: 'pick', onclick }, t)));
}

// ---------------------------------------------------------------- main bareng

let ended = false, waitUntil = 0;

function ask(action) {
  if (g.p.down) { hint('Kamu pingsan. Tunggu temanmu membangunkanmu.'); return false; }
  net.act(action, () => { auto = null; });
  return true;
}

/** Jalan otomatis memberi teman di depan kesempatan lewat dulu, supaya tidak saling bertukar tempat terus. */
let blockedAt = 0;
function mateAhead(now) {
  const goal = auto.kind === 'walk' ? [auto.x, auto.y] : auto.goal;
  const s = goal && stepTo(g, ...goal);
  if (!s || !g.heroes.some((h) => h !== g.p && !h.down && h.x === g.p.x + s[0] && h.y === g.p.y + s[1])) { blockedAt = 0; return false; }
  blockedAt ||= now;
  if (now - blockedAt < 350 - g.p.id * 250) return true;
  blockedAt = 0;
  return false;
}

function connect(token) {
  g = null;
  net = new Net(token, {
    onState,
    onStatus() { if (g) turnLine(performance.now(), true); },
    onGone() { net = null; g = null; close(); showTitle(); open('Main bareng', el('p', {}, 'Ruang ini sudah ditutup atau tempatmu sudah diambil orang lain.'), closeRow()); },
  });
}

function onState(s) {
  if (s.phase === 'lobby') {
    if (g || $('title').hidden) { g = null; showTitle(); }
    ended = false;
    return lobbyPanel();
  }
  const before = g && g.seed === s.game.seed ? snapshot() : null;
  const next = s.game;
  next.p = next.heroes.find((h) => h.id === s.me);
  next.log = next.log.filter((l) => l.who == null || l.who === s.me);
  waitUntil = s.wait ? performance.now() + s.wait.ms : 0;
  if (!before) {
    ended = !!next.over;
    perkShown = '';
    if (panel.open) close();
    begin(next);
    if (next.over) crewEndPanel();
    return;
  }
  // Setelah kalah lalu turun lagi, layar akhir harus hilang.
  if (g.over && !next.over) { ended = false; close(); }
  g = next;
  after(before);
  if (panel.open && live) live();
}

const crewColor = (id) => `--c: ${CREW[-id]}`;
function partyRows() {
  $('party').hidden = $('btn-chat').hidden = $('btn-signal').hidden = !net;
  if (!net) { $('turn').hidden = true; return; }
  const online = (h) => net.state.players.find((p) => p.id === h.id)?.online;
  $('party').replaceChildren(...g.heroes.filter((h) => h !== g.p).map((h) => el('div', { style: crewColor(h.id), class: h.down ? 'down' : online(h) ? '' : 'off' },
    h.down ? `${h.name} pingsan` : online(h) ? h.name : `${h.name} terputus`, el('i', { style: `width: ${(h.hp / h.maxhp) * 100}%` }))));
}

/** Satu baris yang menjawab: siapa yang sedang ditunggu? */
let lineAt = 0;
function turnLine(now, force) {
  if (!g || (!force && now - lineAt < 200)) return;
  lineAt = now;
  const box = $('turn'), { wait, me, acted } = net.state;
  const left = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const names = (wait?.ids || []).map((id) => g.heroes.find((h) => h.id === id).name).join(' dan ');
  const [text, kind] = !net.online ? ['Terputus. Menyambung lagi...', 'lost']
    : g.over ? ['', '']
      : g.p.down ? ['Kamu pingsan. Tunggu ditolong teman.', 'lost']
        : wait?.ids.includes(me) ? [`Giliranmu, ${left} detik`, 'mine']
          : wait && acted.includes(me) ? [`Menunggu ${names}, ${left} detik`, ''] : ['', ''];
  box.hidden = !text;
  box.className = kind;
  if (box.textContent !== text) box.textContent = text;
}

/** Kirim pesan, tutup panelnya kalau berhasil, atau tampilkan alasannya di `problem`. */
async function sendChat(msg, problem) {
  const out = await net?.send('say', msg);
  if (out?.error) { problem.textContent = out.error; return; }
  if (msg.text) draft = '';
  if (problem.isConnected) close();
}
const problemLine = () => el('p', { class: 'error', role: 'alert' });

let draft = ''; // ketikan tetap ada kalau panel lain menyela
function chatPanel() {
  if (!net || !g || g.over) return;
  const problem = problemLine(), list = el('div', { class: 'history', role: 'log' });
  const box = el('input', { maxlength: CHAT_MAX, autofocus: true, autocomplete: 'off', enterkeyhint: 'send', placeholder: 'Tulis pesan', 'aria-label': 'Pesan untuk regu' });
  box.value = draft;
  box.oninput = () => { draft = box.value; };
  const fill = () => {
    const lines = g.chat || [];
    list.replaceChildren(...(lines.length ? lines.map((m) => el('p', { style: crewColor(m.id) }, el('b', {}, g.heroes.find((h) => h.id === m.id).name), ` ${m.text}`)) : [el('p', {}, 'Belum ada pesan.')]));
    list.scrollTop = list.scrollHeight;
  };
  open('Chat', list,
    el('form', { class: 'chat', onsubmit(e) { e.preventDefault(); if (box.value.trim()) sendChat({ text: box.value }, problem); } }, box, el('button', { class: 'main' }, 'Kirim')),
    problem, closeRow());
  fill();
  live = fill;
}

function signalPanel() {
  if (!net || !g || g.over) return;
  const problem = problemLine();
  open('Beri tanda', el('div', { class: 'signals' }, ...Object.entries(SIGNALS).map(([k, text]) => el('button', { onclick: () => sendChat({ k }, problem) }, text))), problem, closeRow());
}

async function coopPanel() {
  open('Main bareng', el('p', {}, 'Mencari server...'), closeRow());
  const room = await probe();
  if (!panel.open || net) return;
  if (!room) {
    return open('Main bareng',
      el('p', {}, 'Main bareng sampai empat orang butuh satu komputer sebagai tuan rumah. Halaman yang kamu buka sekarang hanya bisa untuk main sendiri.'),
      el('p', {}, 'Di komputer yang punya Node.js, unduh gamenya dari GitHub, lalu jalankan di foldernya:'),
      el('p', {}, el('code', {}, 'npm start')),
      el('p', {}, 'Alamat yang muncul di layar bisa dibuka semua orang di Wi-Fi yang sama, termasuk dari HP.'), closeRow());
  }
  const problem = el('p', { class: 'error', role: 'alert' });
  const enter = async (extra) => {
    const out = await join({ cls, ...extra });
    if (out.error) problem.textContent = out.error; else connect(out.token);
  };
  if (room.phase === 'play') {
    const empty = room.players.filter((p) => !p.online);
    return open('Main bareng',
      el('p', {}, empty.length ? 'Permainan sedang berjalan. Kamu bisa meneruskan jagoan yang ditinggal pemainnya.' : 'Permainan sedang berjalan dan semua jagoan sedang dimainkan. Tunggu sampai selesai, ya.'),
      ...empty.map((p) => el('button', { class: 'pick', onclick: () => enter({ seat: p.id }) }, el('b', {}, p.name), el('span', {}, CLASSES[p.cls].name))),
      problem, el('div', { class: 'row' }, el('button', { onclick: coopPanel }, 'Cek lagi'), el('button', { onclick: close }, 'Tutup')));
  }
  if (room.full) return open('Main bareng', el('p', {}, 'Ruang sudah penuh, empat orang.'), el('div', { class: 'row' }, el('button', { onclick: coopPanel }, 'Cek lagi'), el('button', { onclick: close }, 'Tutup')));
  const name = el('input', { id: 'crew-name', maxlength: 12, autocomplete: 'off', value: store.get('name') || '' });
  const go = () => { store.set('name', name.value.trim()); enter({ name: name.value }); };
  name.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  open('Main bareng', el('label', { for: 'crew-name' }, 'Nama panggilanmu'), name, problem,
    el('p', {}, room.players.length ? `Sudah ada di dalam: ${room.players.map((p) => p.name).join(', ')}.` : 'Belum ada orang. Kamu yang pertama, jadi kamu tuan rumahnya.'),
    el('div', { class: 'row' }, el('button', { class: 'main', onclick: go }, 'Gabung'), el('button', { onclick: close }, 'Batal')));
}

let addresses = [];
function lobbyPanel() {
  const { players, me, host } = net.state, self = players.find((p) => p.id === me), here = players.filter((p) => p.online).length;
  if (!addresses.length) probe().then((room) => { if (room?.addresses.length) { ({ addresses } = room); if (net?.state?.phase === 'lobby') lobbyPanel(); } });
  open('Regu',
    addresses.length ? el('p', {}, 'Teman di Wi-Fi yang sama tinggal membuka:', ...addresses.map((a) => el('span', { class: 'address' }, a))) : null,
    ...players.map((p) => el('div', { class: 'item crew', style: crewColor(p.id) }, icon(p.cls), el('div', {}, el('b', {}, p.name + (p.id === me ? ' (kamu)' : '')),
      el('span', {}, `${CLASSES[p.cls].name}${p.id === host ? ', tuan rumah' : ''}${p.online ? '' : ', terputus'}`)))),
    el('div', { class: 'choose', role: 'radiogroup', 'aria-label': 'Jagoanmu' }, ...Object.entries(CLASSES).map(([k, c]) => el('button', { role: 'radio', 'aria-checked': String(k === self.cls), onclick() { cls = k; store.set('cls', k); net.send('class', { cls: k }); } }, icon(k), c.name))),
    el('p', {}, CLASSES[self.cls].blurb),
    el('div', { class: 'row' },
      me === host ? el('button', { class: 'main', disabled: here < 2, onclick: () => net.send('start') }, here < 2 ? 'Menunggu teman' : `Mulai berpetualang (${here} orang)`) : el('button', { disabled: true }, 'Menunggu tuan rumah memulai'),
      el('button', { onclick: quitCrew }, 'Keluar')));
  locked = true;
}

function quitCrew() {
  net.send('leave');
  net.close();
  net = null;
  g = null;
  close();
  showTitle();
}

function crewEndPanel() {
  if (!net || !g?.over) return;
  const fig = (n, label) => el('div', {}, el('b', {}, n), label), { win, by } = g.over, isHost = net.state.host === g.p.id;
  open(win ? 'Desa selamat!' : 'Kalian gugur',
    el('p', {}, win ? 'Kalian pulang bareng membawa mustika. Buto Ijo tinggal cerita.' : `Regu tumbang di lantai ${g.depth}, ${floorInfo(g.depth).name}. Pukulan terakhir dari ${by}.`),
    el('div', { class: 'figures' }, fig(score(g), 'Skor regu'), fig(g.kills, 'Siluman tumbang'), fig(g.saved, 'Warga bebas'), fig(g.turn, 'Giliran')),
    ...g.heroes.map((h) => el('div', { class: 'item crew', style: crewColor(h.id) }, icon(h.cls), el('div', {}, el('b', {}, h.name), el('span', {}, `${CLASSES[h.cls].name}, level ${h.level}`)))),
    el('div', { class: 'row' },
      isHost && win ? el('button', { onclick: () => net.send('delve') }, 'Terus turun') : null,
      isHost ? el('button', { class: 'main', onclick: () => net.send('lobby') }, 'Kembali ke regu') : null,
      el('button', { onclick: quitCrew }, 'Keluar')),
    isHost ? null : el('p', {}, 'Tuan rumah yang memutuskan main lagi.'));
  locked = true;
  live = crewEndPanel;
}

// ---------------------------------------------------------------- masukan

$('act-ability').onclick = () => { auto = null; run({ type: 'ability' }); };
$('act-ultimate').onclick = () => { auto = null; run({ type: 'ultimate' }); };
$('act-roll').onclick = roll;
$('act-explore').onclick = explore;
$('act-wait').onclick = () => { auto = null; run({ type: 'wait' }); };
$('act-stairs').onclick = useStairs;
$('act-bag').onclick = bagPanel;
$('btn-menu').onclick = menuPanel;
$('btn-chat').onclick = chatPanel;
$('btn-signal').onclick = signalPanel;

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  KeyQ: [-1, -1], KeyE: [1, -1], KeyZ: [-1, 1], KeyC: [1, 1], Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};
const KEYS = { KeyF: () => run({ type: 'ability' }), KeyR: () => run({ type: 'ultimate' }), KeyX: explore, Space: roll, KeyG: () => run({ type: 'wait' }), Numpad5: () => run({ type: 'wait' }), Enter: useStairs, KeyI: bagPanel, KeyT: chatPanel, KeyV: signalPanel, Escape: menuPanel };
const held = new Set();
let fresh = null, bumpAt = 0, lastFrame = 0;
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());

/** Main sendiri: sabetan jatuh kalau pemain belum beraksi sampai waktunya habis. Di co-op server yang menghitung. */
let jabTurn = -1, jabAt = 0;
function jabClock(now) {
  if (net || g.over || panel.open || g.p.perks || !jabs(g).length) { jabTurn = -1; return; }
  if (jabTurn !== g.turn) { jabTurn = g.turn; jabAt = now + JAB.ms; }
  if (now < jabAt) return;
  const before = snapshot();
  landJabs(g);
  after(before);
}

/** Berguling ke arah tombol yang ditahan; tanpa arah, mesin memilih yang paling aman. */
function roll() {
  auto = null;
  const [dx, dy] = [0, 1].map((n) => Math.sign([...held].reduce((sum, k) => sum + MOVES[k][n], 0)));
  run(dx || dy ? { type: 'roll', dx, dy } : { type: 'roll' });
}

/** Jalan bebas selama tombol arah ditahan. Menabrak musuh berarti menyerangnya. */
function freeWalk(now, dt) {
  const me = view.me ??= { x: g.p.x, y: g.p.y }, { p } = g;
  const dir = [0, 0];
  if (!panel.open && !g.over && !p.down && !p.perks) {
    // Ketukan yang lebih singkat dari satu bingkai tetap terhitung lewat `fresh`.
    for (const k of held.size ? held : fresh ? [fresh] : []) { dir[0] += MOVES[k][0]; dir[1] += MOVES[k][1]; }
  }
  const dx = Math.sign(dir[0]), dy = Math.sign(dir[1]), ready = !net || net.ready;
  if (fresh) bumpAt = 0;
  if ((dx || dy) && ready && now >= bumpAt) {
    const foe = monsterAt(g, p.x + dx, p.y + dy);
    const close = fresh || ((me.x - p.x) * dx >= 0 && (me.y - p.y) * dy >= 0);
    if (close && (foe || solidAt(g, p.x + dx, p.y + dy))) {
      bumpAt = foe ? now + STEP_MS * 2 : Infinity; // warung dan altar cukup sekali per tekan
      fresh = null;
      run({ type: 'move', dx, dy });
      return;
    }
  }
  fresh = null;
  const blocked = (x, y) => !passable(g, x, y) || !!monsterAt(g, x, y) || !!solidAt(g, x, y);
  const move = stride(me, p, [dx, dy], dt, blocked);
  if (move && ready) run({ type: 'move', dx: move[0], dy: move[1] });
}

addEventListener('keydown', (e) => {
  if (panel.open || $('game').hidden || !g || g.over || e.ctrlKey || e.metaKey || e.altKey) return;
  // Tombol yang sedang difokus dengan Tab tetap bisa ditekan lewat Enter dan Spasi.
  if (e.target.matches?.('button:focus-visible') && (e.code === 'Enter' || e.code === 'Space')) return;
  const move = MOVES[e.code], digit = /^Digit([1-9])$/.exec(e.code);
  if (!move && !digit && !KEYS[e.code]) return;
  e.preventDefault();
  if (e.repeat) return;
  if (e.code !== 'KeyX') auto = null;
  if (move) { if (g.p.down) ask(); held.add(e.code); fresh = e.code; }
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
  if (!g || $('game').hidden) return; // versi coba punya putarannya sendiri
  if (net) turnLine(now);
  if (auto && !panel.open && now - lastStep > STEP_MS && (!net || (net.ready && !mateAhead(now)))) { lastStep = now; autoStep(); }
  jabClock(now);
  freeWalk(now, Math.min(100, now - lastFrame));
  lastFrame = now;
  view.draw(g, now);
}

showTitle();
if (savedTicket()) connect(savedTicket());
requestAnimationFrame(frame);
