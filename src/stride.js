// Gerak bebas jagoan. Aturan main tetap memakai petak: posisi di sini hanya geseran
// halus di dalam petak, dan satu giliran lewat setiap kali batas petak dilintasi.

/** Lama berjalan sejauh satu petak, dalam milidetik. */
export const STEP_MS = 180;
/** Seberapa dekat jagoan boleh merapat ke dinding atau musuh, dalam petak. */
const NEAR = 0.2;

const toward = (from, to, by) => (Math.abs(to - from) <= by ? to : from + Math.sign(to - from) * by);

/**
 * Geser `me` {x, y} sesuai arah tombol selama `dt` milidetik. `p` adalah petak jagoan.
 * Kembalikan [dx, dy] kalau petak berikutnya harus dimasuki, atau null.
 */
export function stride(me, p, [ax, ay], dt, blocked) {
  const by = dt / STEP_MS, from = [me.x, me.y];
  let x = me.x - p.x, y = me.y - p.y, move = null;
  const far = Math.max(Math.abs(x), Math.abs(y));
  if (far > 5) { x = y = 0; me.glide = false; }
  // Petaknya berubah bukan karena tombol (klik, jelajah, terpental): meluncur ke tengah petak.
  else if (far > 0.51 || me.glide) {
    const part = Math.min(1, (by * Math.max(1, far)) / far);
    x -= x * part; y -= y * part;
    me.glide = part < 1;
  } else {
    const len = Math.hypot(ax, ay) || 1;
    x += (ax / len) * by; y += (ay / len) * by;
    // Menabrak dinding di sebelah celah: geser ke celahnya. Masuk celah sempit: rapikan ke tengahnya.
    const slip = (o, sx, sy, dx, dy) => {
      if (Math.abs(o) <= NEAR) return o;
      if (blocked(p.x + dx, p.y + dy)) return blocked(p.x + sx, p.y + sy) || blocked(p.x + sx + dx, p.y + sy + dy) ? o : o + Math.sign(o) * by;
      return blocked(p.x + sx + dx, p.y + sy + dy) ? toward(o, Math.sign(o) * NEAR, by) : o;
    };
    if (ay && !ax) x = slip(x, Math.sign(x), 0, 0, ay);
    if (ax && !ay) y = slip(y, 0, Math.sign(y), ax, 0);
    const rein = (o, wall) => (wall && Math.abs(o) > NEAR ? toward(o, Math.sign(o) * NEAR, by * 2) : Math.max(-0.5, Math.min(0.5, o)));
    x = rein(x, blocked(p.x + Math.sign(x), p.y));
    y = rein(y, blocked(p.x, p.y + Math.sign(y)));
    let dx = Math.abs(x) === 0.5 ? Math.sign(x) : 0, dy = Math.abs(y) === 0.5 ? Math.sign(y) : 0;
    if (!ax && !ay) dx = dy = 0;
    if (dx && dy && blocked(p.x + dx, p.y + dy)) dy = 0;
    if (dx || dy) move = [dx, dy];
  }
  me.x = p.x + x; me.y = p.y + y;
  me.moving = me.x !== from[0] || me.y !== from[1];
  return move;
}
