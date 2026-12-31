// Server main bareng satu jaringan, sekaligus server statis: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Room } from './room.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
// Server ini terbuka ke jaringan, jadi hanya berkas game yang boleh diambil.
const PUBLIC = /^(index\.html|style\.css|src[/\\][\w-]+\.js|assets[/\\]fonts[/\\][\w.-]+)$/;

export function lanAddresses(port) {
  return Object.values(networkInterfaces()).flat()
    .filter((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.'))
    .map((n) => `http://${n.address}:${port}`);
}

export function createGameServer(room = new Room()) {
  const json = (res, code, body) => res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));

  async function body(req) {
    let text = '';
    for await (const chunk of req) {
      text += chunk;
      if (text.length > 2000) throw new Error('terlalu besar');
    }
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') throw new Error('bukan objek');
    return data;
  }

  function stream(req, res, token) {
    if (!room.find(token)) return json(res, 403, { error: 'Kamu belum bergabung.' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    req.socket.setNoDelay(true);
    res.write('retry: 1000\n\n');
    const send = (text) => res.write(`data: ${text}\n\n`);
    const beat = setInterval(() => res.write(': hidup\n\n'), 15_000);
    res.on('close', () => { clearInterval(beat); room.disconnect(token, send); });
    room.connect(token, send);
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
      if (path === '/api/room' && req.method === 'GET') return json(res, 200, { ...room.summary(), member: !!room.find(url.searchParams.get('token')), addresses: lanAddresses(server.address().port) });
      if (path === '/api/events' && req.method === 'GET') return stream(req, res, url.searchParams.get('token'));
      if (path.startsWith('/api/')) {
        // Wajib JSON: situs lain jadi tidak bisa mengirim perintah lewat browser pemain.
        if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 405, { error: 'Permintaan ditolak.' });
        const data = await body(req);
        const out = path === '/api/join' ? room.join(data) : path === '/api/do' ? room.handle(data.token, data) : { error: 'Tidak ditemukan.' };
        return json(res, out.error ? 400 : 200, out);
      }
      const name = path === '/' ? 'index.html' : normalize(path.slice(1));
      if (req.method !== 'GET' || !PUBLIC.test(name) || name.includes(`..${sep}`)) throw new Error('tidak boleh');
      const file = await readFile(join(root, name));
      res.writeHead(200, { 'Content-Type': TYPES[extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(file);
    } catch {
      if (!res.headersSent) json(res, 404, { error: 'Tidak ditemukan.' });
    }
  });
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 8080;
  const server = createGameServer();
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} sedang dipakai. Coba: PORT=8090 npm start` : e.message);
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => {
    const lan = lanAddresses(port);
    console.log(`\nIstanaPresiden siap.\n\n  Di komputer ini   http://localhost:${port}`);
    for (const a of lan) console.log(`  Untuk temanmu     ${a}`);
    if (!lan.length) console.log('  Komputer ini belum tersambung ke jaringan.');
    console.log('\nTeman harus memakai Wi-Fi yang sama. Tekan Ctrl+C untuk berhenti.\n');
  });
}
