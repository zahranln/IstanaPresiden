# Goa Siluman

Roguelike browser bertema mitos Nusantara. Turun delapan lantai goa yang selalu berubah, lawan tuyul, pocong, kuntilanak, dan kawan-kawannya, lalu rebut mustika desa dari Buto Ijo.

![Layar judul](docs/judul.webp)

| Lorong Akar | Melawan Buto Ijo |
|---|---|
| ![Bermain](docs/main.webp) | ![Bos](docs/bos.webp) |

Ditulis dengan JavaScript murni: tanpa framework, tanpa build, tanpa dependensi. Semua gambar digambar dari teks di `src/sprites.js`, dan semua suara disintesis langsung oleh browser.

## Menjalankan

Butuh Node 20 ke atas.

```bash
npm start
```

Lalu buka http://localhost:8080. Isi repo ini juga bisa langsung dipasang di GitHub Pages atau hosting statis lain.

## Isi game

- **Tiga jagoan:** Pendekar (tebasan memutar), Dukun (bola api), Pemburu (panah).
- **Sembilan siluman dan satu bos**, masing-masing dengan kelakuan sendiri: tuyul mencuri lalu kabur, babi ngepet menyeruduk, kuntilanak menembus dinding.
- **Perlengkapan, jamu, ajian, dan jimat**, ditambah warung Mbok di beberapa lantai.
- **Pilih satu dari tiga ilmu** setiap naik level.
- **Tantangan harian:** semua orang mendapat goa yang sama pada tanggal yang sama.
- **Tersimpan otomatis** di browser, dan bisa dimainkan di HP.

## Kontrol

| Tombol | Aksi |
|---|---|
| Ketuk atau klik peta | Jalan ke sana, serang musuh di sebelah, atau tembak musuh jauh |
| Panah, WASD, numpad | Jalan dan menyerang |
| Q E Z C | Jalan diagonal |
| F | Jurus |
| X | Jelajah otomatis |
| Spasi | Tunggu |
| Enter | Pergi ke tangga, lalu turun |
| I | Tas |
| 1 sampai 9 | Gunakan isi tas |

## Struktur kode

| Berkas | Isi |
|---|---|
| `src/data.js` | Semua angka: jagoan, siluman, barang, ilmu |
| `src/game.js` | Aturan main, tanpa DOM |
| `src/map.js` | Pembuat lantai, garis pandang, pencarian jalan |
| `src/render.js`, `src/sprites.js` | Gambar di canvas |
| `src/main.js` | Antarmuka dan masukan |
| `tools/bot.mjs` | Bot yang memainkan game sampai selesai |

## Tes dan keseimbangan

```bash
npm test
```

Selain tes aturan, bot memainkan 24 game utuh dan memeriksa state setelah setiap aksi. Untuk menakar tingkat kesulitan setelah mengubah `src/data.js`:

```bash
npm run sim -- 40
```

Font: [Jersey 15](https://fonts.google.com/specimen/Jersey+15) dan [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans), keduanya berlisensi SIL OFL (lihat `assets/fonts`).
