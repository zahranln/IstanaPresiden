// Sambungan ke server main bareng (server/index.mjs). Server memegang permainan;
// browser hanya mengirim aksi dan menerima keadaan terbaru.

const KEY = 'goa-siluman:regu';
// sessionStorage: tiap tab satu jagoan, dan tetap ingat kalau halaman dimuat ulang.
const ticket = {
  get() { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set(v) { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch { /* tanpa penyimpanan, hanya tidak bisa muat ulang */ } },
};
export const savedTicket = () => ticket.get();

/** Keadaan ruang, atau null kalau halaman ini tidak dibuka dari server main bareng. */
export async function probe(token = '') {
  try {
    const res = await fetch(`api/room?token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout?.(4000) });
    const room = res.ok ? await res.json() : null;
    return room && Array.isArray(room.players) ? room : null;
  } catch { return null; }
}

async function post(path, body) {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await res.json();
  } catch { return { error: 'Server tidak menjawab.' }; }
}

/** Gabung ke ruang. Kembalikan { token } atau { error }. */
export const join = (body) => post('api/join', body);

export class Net {
  constructor(token, handlers) {
    this.token = token;
    this.on = handlers;
    this.state = null;
    this.online = false;
    this.busy = false;
    this.need = 0; // nomor siaran yang harus tiba dulu sebelum aksi berikutnya
    this.queue = null;
    ticket.set(token);
    this.open();
  }

  open() {
    this.source = new EventSource(`api/events?token=${encodeURIComponent(this.token)}`);
    this.source.onmessage = (e) => {
      this.state = JSON.parse(e.data);
      this.stateAt = performance.now();
      if (!this.online) { this.online = true; this.on.onStatus(true); }
      this.on.onState(this.state);
      this.flush();
    };
    this.source.onerror = () => {
      this.online = false;
      this.need = 0;
      this.on.onStatus(false);
      if (this.source.readyState === EventSource.CLOSED) this.retry();
    };
  }

  /** Sudah boleh mengirim aksi baru? */
  get ready() {
    const s = this.state;
    return this.online && !this.busy && !!s && s.seq >= this.need && !s.acted.includes(s.me);
  }

  /** Kirim aksi sekarang, atau simpan satu aksi terakhir sampai giliran berikutnya. */
  act(action, onRefused) {
    if (!this.ready) { this.queue = { action, onRefused }; return; }
    this.queue = null;
    this.busy = true;
    post('api/do', { token: this.token, type: 'act', action }).then((out) => {
      this.busy = false;
      this.need = out.seq || 0;
      if (!out.ok && !out.busy) onRefused?.();
      this.flush();
    });
  }

  flush() {
    if (this.queue && this.ready) this.act(this.queue.action, this.queue.onRefused);
  }

  send(type, extra = {}) { return post('api/do', { token: this.token, type, ...extra }); }

  /** Browser menyerah menyambung: tanya server apakah tiket ini masih berlaku. */
  retry() {
    clearTimeout(this.timer);
    // Jeda ini juga mencegah tiket terhapus saat halaman sedang ditutup atau dimuat ulang.
    this.timer = setTimeout(async () => {
      const room = await probe(this.token);
      if (this.closed) return;
      if (!room) return this.retry();
      if (room.member) return this.open();
      this.close();
      this.on.onGone();
    }, 1000);
  }

  close() { this.closed = true; clearTimeout(this.timer); this.source.close(); ticket.set(null); }
}
