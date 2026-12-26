# Goa Siluman

Roguelike browser bertema mitos Nusantara. Turun delapan lantai goa yang selalu berubah, lawan tuyul, pocong, kuntilanak, dan kawan-kawannya, kalahkan Nyi Blorong di tengah jalan, lalu rebut mustika desa dari Buto Ijo.

![Layar judul](docs/judul.webp)

| Pawang dan macannya melawan Nyi Blorong | Melawan Buto Ijo |
|---|---|
| ![Nyi Blorong](docs/blorong.webp) | ![Buto Ijo](docs/bos.webp) |

Ditulis dengan JavaScript murni: tanpa framework, tanpa build, tanpa dependensi. Semua gambar digambar dari teks di `src/sprites.js`, dan semua suara serta musik disintesis langsung oleh browser.

## Menjalankan

Butuh Node 20 ke atas.

```bash
npm start
```

Lalu buka http://localhost:8080. Isi repo ini juga bisa langsung dipasang di GitHub Pages atau hosting statis lain.

## Isi game

- **Empat jagoan:** Pendekar (tebasan memutar), Dukun (bola api), Pemburu (panah), Pawang (memanggil macan).
- **Sepuluh siluman dan dua bos**, masing-masing dengan kelakuan sendiri: tuyul mencuri lalu kabur, babi ngepet menyeruduk, kuntilanak menembus dinding.
- **Perlengkapan, jamu, ajian, dan jimat**, ditambah warung Mbok di beberapa lantai.
- **Altar sesajen** dengan tiga pilihan: tukar nyawa dengan ilmu, tukar kepeng dengan senjata lebih tajam, atau terima pusaka terkutuk.
- **Jurus pamungkas** untuk tiap jagoan, terisi setiap kali musuh tumbang.
- **Warga tawanan** yang dijaga siluman dan bisa dibebaskan.
- **Petunjuk pemula** yang muncul sesuai situasi, masing-masing sekali saja.
- **Goa Tanpa Dasar:** setelah menang, terus turun tanpa batas dengan musuh yang makin kuat.
- **Siluman pilihan** yang berpendar: Ganas, Gesit, atau Kebal, dan selalu menjatuhkan barang.
- **Watak senjata:** keris beracun, tombak menembus, kujang menebas ganda, gada memingsankan.
- **Musik gamelan** yang disusun langsung oleh kode, berbeda di tiap wilayah.
- **Lima belas prasasti** (pencapaian) yang tersimpan antar permainan.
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
| R | Jurus pamungkas |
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
| `src/tips.js` | Petunjuk pemula |
| `src/achievements.js` | Prasasti dan catatan seumur hidup |
| `src/main.js` | Antarmuka dan masukan |
| `tools/bot.mjs` | Bot yang memainkan game sampai selesai |

## Tes dan keseimbangan

```bash
npm test
```

Selain tes aturan, bot memainkan puluhan game utuh, termasuk Goa Tanpa Dasar, dan memeriksa state setelah setiap aksi. Untuk menakar tingkat kesulitan setelah mengubah `src/data.js`:

```bash
npm run sim -- 40
```

Tambahkan `1 dasar` di belakangnya untuk mengukur seberapa dalam bot bisa turun setelah menang.

Font: [Jersey 15](https://fonts.google.com/specimen/Jersey+15) dan [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans), keduanya berlisensi SIL OFL (lihat `assets/fonts`).
