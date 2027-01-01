# IstanaPresiden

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

Lalu buka http://localhost:8080. Isi repo ini juga bisa langsung dipasang di GitHub Pages atau hosting statis lain, tapi di sana hanya untuk main sendiri.

## Main bareng satu jaringan

![Empat jagoan melawan rombongan siluman](docs/regu.webp)

Dua sampai empat orang bisa turun ke goa yang sama, dari HP maupun laptop, tanpa internet.

1. Di satu komputer, jalankan `npm start`. Alamat untuk teman tampil di terminal, misalnya `http://192.168.1.5:8080`.
2. Semua orang di Wi-Fi yang sama membuka alamat itu dan menekan **Main bareng**.
3. Orang pertama menjadi tuan rumah dan menekan **Mulai berpetualang**.

Aturannya:

- Siluman bergerak setelah semua jagoan yang sedang bertarung beraksi, paling lama sepuluh detik. Yang sedang tidak melihat musuh tidak menahan siapa pun.
- Jagoan yang nyawanya habis pingsan, dan bangun kalau temannya berjalan ke arahnya. Permainan baru kalah kalau semua pingsan.
- Pengalaman didapat semua orang, kepeng dibagi rata, dan barang milik yang memungut.
- Tombol **Chat** untuk mengetik dan melihat 20 pesan terakhir, tombol **Tanda** untuk pesan cepat seperti "Tolong!". Keduanya muncul di atas avatar tanpa memakan giliran, dan yang pingsan pun bisa memakainya.
- Turun tangga harus bareng. Makin banyak jagoan, makin tebal nyawa musuhnya.
- Kalau sambungan putus, jagoannya menunggu satu menit sebelum pingsan. Buka lagi alamatnya untuk meneruskan.

Main bareng tidak mencatat rekor dan prasasti, dan hilang kalau servernya dimatikan. Kalau teman tidak bisa membuka alamatnya, izinkan Node.js di firewall komputer tuan rumah. Beberapa Wi-Fi umum memang memblokir sambungan antarperangkat; hotspot HP biasanya bisa. Servernya tidak memakai kata sandi, jadi jalankan hanya di jaringan yang kamu percaya.

## Isi game

- **Pertarungan ala soulslike:** siluman mengayun dengan aba-aba petak merah, diselingi sabetan cepat yang petaknya kuning hanya sekejap. Menyerang dan berguling memakan stamina, dan berguling membuatmu kebal sesaat. Sengaja dibuat kejam: bot penguji hanya menang sekitar satu dari sepuluh kali.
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
- **Main bareng** sampai empat orang di jaringan yang sama.
- **Tersimpan otomatis** di browser, dan bisa dimainkan di HP.

## Kontrol

| Tombol | Aksi |
|---|---|
| Ketuk atau klik peta | Jalan ke sana, serang musuh di sebelah, atau tembak musuh jauh |
| Panah, WASD, numpad | Tahan untuk jalan bebas, arahkan ke musuh untuk menyerang |
| Q E Z C | Jalan diagonal |
| F | Jurus |
| R | Jurus pamungkas |
| X | Jelajah otomatis |
| Spasi | Berguling ke arah yang ditahan, atau menjauh dari musuh |
| G | Tunggu |
| Enter | Pergi ke tangga, lalu turun |
| I | Tas |
| 1 sampai 9 | Gunakan isi tas |
| T | Chat, saat main bareng |
| V | Beri tanda cepat, saat main bareng |

### Versi coba aksi penuh

Tombol **Coba aksi penuh** di layar judul membuka arena kecil waktu nyata: Pendekar melawan gelombang yang makin susah, berisi kesepuluh jenis siluman goa selain bos. Butuh keyboard.

Tombol **Jelajah desa malam** memakai gerak dan siluman yang sama di peta acak berisi delapan tempat. Siluman bebas mengejar ke mana saja, jalan buntu berisi jamu, dan gapura di tempat terjauh membuka desa berikutnya yang lebih susah begitu tidak ada siluman tersisa.

| Tombol | Aksi |
|---|---|
| WASD atau panah | Gerak bebas, sekaligus arah serangan |
| Klik kiri atau J | Menebas |
| Spasi | Berguling, kebal sesaat |
| Esc | Jeda |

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
| `src/aksi.js` | Aturan versi coba aksi penuh: hitbox, stamina, siluman, dan gelombangnya |
| `src/desa.js`, `src/malam.js` | Pembuat peta desa malam, dan gambarnya |
| `src/coba.js` | Gambar, masukan, dan layar versi coba |
| `src/stride.js` | Gerak bebas jagoan di antara petak |
| `src/net.js` | Sambungan browser ke server main bareng |
| `server/room.mjs` | Ruang, ronde, dan pemain yang terputus |
| `server/index.mjs` | Server HTTP: berkas game dan siaran keadaan |
| `tools/bot.mjs` | Bot yang memainkan game sampai selesai |

## Tes dan keseimbangan

```bash
npm test
```

Selain tes aturan, bot memainkan puluhan game utuh, termasuk Goa Tanpa Dasar, dan memeriksa state setelah setiap aksi. Untuk menakar tingkat kesulitan setelah mengubah `src/data.js`:

```bash
npm run sim -- 40
```

Untuk regu, pakai `npm run sim:coop -- 12`. Tambahkan `1 dasar` di belakang `npm run sim -- 40` untuk mengukur seberapa dalam bot bisa turun setelah menang.

Font: [Jersey 15](https://fonts.google.com/specimen/Jersey+15) dan [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans), keduanya berlisensi SIL OFL (lihat `assets/fonts`).
