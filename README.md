# Garuda Kickoff

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Jihuayz/garuda-kickoff/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Jihuayz/garuda-kickoff/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sepak bola 5 lawan 5, top-down 2D di canvas: **Garuda Merah** (kamu, menyerang ke kanan) melawan **Komodo Biru** di Stadion Merah Putih. Satu laga berlangsung 90 detik nyata yang ditampilkan sebagai 90 menit laga — 1 detik sama dengan 1 menit. Cetak gol sebanyak-banyaknya sebelum peluit panjang!

## Cara main

| Kontrol | Aksi |
| --- | --- |
| WASD / panah | Gerak |
| Spasi (tahan, lalu lepas) | Tembak — makin lama ditahan, makin keras |
| X | Oper ke rekan terbaik |
| Klik mouse | Oper ke titik yang diklik |
| Shift | Sprint (menguras stamina) |
| Enter | Mulai laga / main lagi |
| R | Main lagi setelah full time |
| M | Bisu / nyalakan suara |

## Fitur

- Laga 5v5 lengkap: kickoff, gol + selebrasi konfeti, peluit akhir, layar hasil, dan restart.
- Kiper AI yang membaca arah bola dan menerjang titik potong; rekan AI yang mendukung serangan dan menekan saat bertahan.
- Tembakan bermuatan (charge shot), operan, tekel, stamina sprint, dan bola yang memantul di tiang serta melambung saat ditembak keras.
- Suara disintesis WebAudio: peluit, sorakan penonton, bunyi tendangan, dan klakson gol — tanpa file suara.
- Penonton yang melompat mengikuti kemeriahan laga, papan iklan Stadion Merah Putih, dan papan skor + jam laga yang selalu terbaca.
- Aksesibel: status laga diumumkan lewat `aria-live` untuk screen reader.
- Tanpa library, tanpa build step, tanpa network, tanpa aset eksternal.

## Cara jalan lokal

```sh
node serve.ts
```

Lalu buka <http://localhost:8080> di browser.

## Struktur kode

| File | Isi |
| --- | --- |
| `game/index.html` | Halaman game + kanvas |
| `game/src/main.js` | Loop frame, fit canvas, hook playtest |
| `game/src/config.js` | Semua konstanta: lapangan, bola, pemain, tim, formasi |
| `game/src/physics.js` | Gerak pemain & bola, tabrakan, operan, tembakan, tekel |
| `game/src/ai.js` | Otak pemain non-manusia: kiper, giring, dukung, bertahan |
| `game/src/match.js` | State machine laga: title, kickoff, play, goal, fulltime |
| `game/src/render.js` | Menggambar tribun, lapangan, pemain, bola, HUD |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/audio.js` | SoundBoard WebAudio |
| `main.ts` | Membangun `dossier.json` untuk make.fun |
| `serve.ts` | Server statis lokal |

## Parameter `?shot=`

Untuk tangkapan layar yang deterministik, buka game dengan salah satu preset ini (seed default 1):

| Preset | Isi |
| --- | --- |
| `?shot=start&seed=1` | Layar judul, skor 0-0, menit 1' |
| `?shot=play&seed=1` | Laga berjalan, Garuda unggul 1-0, menit 63', penyerang menggiring di kotak penalti |
| `?shot=goal&seed=1` | Selebrasi gol, Garuda unggul 2-1, menit 78', konfeti di gawang kanan |
| `?shot=end&seed=1` | Full time, Garuda menang 3-2, menit 90' |

## Lisensi

MIT — lihat [LICENSE](LICENSE).

---

Dibangun untuk kompetisi [best-soccer-game-20261207-1600](https://make.fun/?ref=awn81n1a) di make.fun.
