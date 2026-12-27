# Timeless Journey

Jurnal harian untuk Android: gambar, video, suara, lagu, stiker, lokasi dan soalan harian. Semua data disimpan dalam telefon.

## Download

**[Download Timeless Journey 1.37 (APK, 22 MB)](https://github.com/hamzahkojai/timeless-journey-app/raw/main/download/timeless-journey.apk)**

Untuk Android 10 ke atas. iPhone tak boleh.

1. Tekan link di atas dan tunggu fail siap download.
2. Buka fail tu. Kalau phone minta izin pasang app dari luar Play Store, benarkan untuk browser yang kau guna.
3. Kalau Play Protect tanya, pilih untuk terus pasang. App ni tak ada dalam Play Store, jadi amaran tu biasa.

Jurnal kau disimpan dalam phone kau sendiri. Buat backup dalam Tetapan sebelum buang app atau tukar phone.

Dah ada versi lama? Pasang je versi baru atas app tu, jurnal kau tak hilang. Link di atas sentiasa bagi versi terbaru.

## Apa yang ada

- **Animasi pembukaan 3D.** Jurnal terbuka jadi dunia kertas bila app dibuka dari ikon. Tekan skrin untuk langkau. Tak dimainkan bila app dibuka dari widget, notifikasi atau app lain.
- **Mode tablet.** Pada skrin besar app menyusun diri sendiri: tab di tepi, empat buku sebaris, dan bila tablet melintang, kalendar di sebelah senarai dan gambar di sebelah cerita. Tegak atau melintang ditentukan dalam `src/lib/wide.ts`, rupanya di hujung `src/styles.css`. Animasi pembukaan ada versi lebar sendiri.
- **Rak buku.** Banyak buku, setiap satu dengan kulit yang boleh dihias: warna, corak, gambar, tulisan dan stiker.
- **17 style kulit siap.** Kain, kulit, klasik, spiral, batik, marmar, neon dan lain-lain, dengan nama buku tu sendiri, boleh tukar warna dan letak gambar. Dilukis dalam `src/lib/skins.ts` dengan bahan dari `src/assets/skins` (dibuat oleh `tools/covers/skins.py`, tiada gambar orang lain). Sama atas rak, pada buku 3D dan dalam buku PDF.
- **Tali getah** pada setiap buku. Ditarik keluar dulu sebelum buku terbuka, dan dipasang balik bila buku ditutup (`src/lib/strap.ts`).
- **Buku ring 3D.** Setiap entri jadi dua muka scrapbook: gambar di kiri, cerita di kanan. Page melengkung ikut jari, berkipas bila slider ditarik, dan kulitnya boleh ditutup. Dilukis dengan WebGL2 (`src/lib/binder.ts`, `leafart.ts`, `bend.ts`); telefon yang tak boleh WebGL2 dapat paparan kad kipas yang lama.
- **Lagu.** Dimainkan sebagai vinil, CD, kaset atau album.
- **Rak lagu.** Semua lagu dalam entri jadi piring hitam atas rak. Tekan satu: cover naik, piring keluar, jarum turun, lagu main, dan entrinya boleh dibuka.
- **Stiker.** 90 stiker bergerak, 170 stiker 3D, lukisan, kata-kata, serta gambar dan GIF sendiri. Sumber dan lesen dalam `public/stickers/README.md`.
- **Stiker dalam buku.** Buku ring susun stiker sendiri dalam ruang kosong setiap muka: 175 stiker potong (bunga, burung, setem, barang lama dan lain-lain), ikut tema yang dipilih untuk buku tu, dan boleh ditukar satu-satu muka. Gambar sendiri boleh jadi stiker; latar yang kosong dipotong sendiri (`src/lib/deco.ts`).
- **Media.** Kamera telefon untuk gambar dan video tanpa had masa, rakaman suara, dan galeri dalam app, dengan pemegang di tepi untuk terus ke gambar lama.
- **Tarikh ikut gambar.** Tarikh, masa dan lokasi dibaca dari EXIF, metadata video atau nama fail (contohnya gambar WhatsApp). Gambar dari beberapa hari boleh dipecahkan jadi entri ikut hari.
- **Lagu.** Cari lagu (pratonton 30 saat dari iTunes) atau guna fail lagu sendiri.
- **Kalendar, Media, Peta.** Kalendar bergambar, semua media ikut bulan, dan gambar di atas peta.
- **Tayangan, pada hari ini dulu, kegemaran, mood, tag, carian.**
- **Backup.** Export satu ZIP yang disemak semula selepas ditulis. Import dari Timeless Journey, Journey dan Day One.
- **Backup automatik** setiap hari, minggu atau bulan ke satu fail yang dipilih, contohnya dalam Google Drive. Fail itu dibaca semula selepas ditulis.
- **Widget "Tangkap atau tulis"**: sebelah terus ke kamera dalam app (gambar, video, galeri dan kotak menulis), sebelah lagi terus ke halaman kosong.
- **Cakap jadi tulisan** dalam telefon sendiri, tanpa internet, untuk Melayu Malaysia yang bercampur English.
- **Video rekap bulanan**: gambar, klip dan tulisan sebulan jadi satu video dengan lagu, dari tab Media.
- **Buku PDF**: satu buku atau beberapa bulan jadi buku A5 sedia cetak, dari pilihan di bawah buku pada rak.
- **Surat untuk masa depan**: surat dengan gambar dan suara yang terkunci sampai tarikhnya, dengan notifikasi pada hari tu.
- **Kad untuk share** dari mana-mana entri: lima gaya, tiga saiz, terus kongsi atau simpan ke galeri.
- **Pindahkan entri** ke buku lain, banyak sekali gus, dan boleh batalkan.
- **Animasi folder.** Bila folder dalam Simpanan ditekan, dia naik dan terbuka, dan gambarnya terbang keluar ke tempat masing-masing. Bila balik, gambar masuk semula (`src/lib/unfold.ts`, laluannya dalam `arc.ts`). Sentuh skrin untuk terus ke penghujung.
- **Kad link bergambar** dalam Simpanan dan entri: gambar dan tajuk diambil dari laman tu sendiri (`src/lib/preview.ts`), dan bila laman hanya melayan pelayar, melalui pelayar tersembunyi (`PageLook.java`). Laman yang hanya terbuka untuk orang (contohnya Shopee) boleh dibuka dalam app, dan gambar yang nampak diambil dengan satu butang (`PagePick.java`). Gambar disimpan dalam telefon. Rupanya dalam `src/ui/LinkCard.tsx`. Entri tanpa gambar sendiri pakai gambar link sebagai gambar utama di semua tempat (`visuals` dalam `store.ts`).
- **Throwback setiap hari** di skrin utama: gambar dan video dari tarikh yang sama pada tahun-tahun lepas, dimainkan macam story. Gambar dalam phone dicari sendiri. Dari Google Photos, gambar dipilih melalui pemilih gambar Android (Google tak benarkan app lain baca semua), dan app simpan salinan kecil dalam `files/journal/throwback/`, di luar backup (`src/lib/throwback.ts`, `OldPhotos.java`).
- **Umur keluarga** di skrin utama, **kali pertama** (milestone), dan **widget** dengan gambar kenangan dan soalan hari ini.
- **Kunci PIN dan cap jari, peringatan menulis (sekali sehari atau setiap beberapa jam), tema siang dan malam.** PIN menutup skrin app, tetapi tidak menyulitkan fail.
- **English atau Bahasa Malaysia.** Dipilih masa app pertama kali dibuka, atau dalam Tetapan. Semua skrin, widget dan notifikasi ikut. Setiap ayat ditulis berpasangan: `t('Simpan', 'Save')` dari `src/lib/lang.ts`, dan `Words.t` dalam kod Android.

## Struktur

| Folder | Isi |
| --- | --- |
| `src/` | Antara muka (React + TypeScript) |
| `src/lib/when.ts` | Cara tarikh dan lokasi gambar ditentukan |
| `src/lib/places.ts`, `tools/places/` | Nama tempat yang disimpan dalam app (Overture Maps), dan cara fail tu dibuat |
| `src/lib/backup.ts`, `convert.ts` | Backup dan import dari app lain |
| `src/lib/native-web.ts` | Pengganti kod Android supaya app boleh jalan dalam pelayar |
| `android/app/src/main/java/` | Kod Android: storan, kamera, galeri, suara, lokasi, backup, peringatan |

Dalam telefon, data ada dalam `files/journal/`: `data/` untuk entri dan buku (JSON), `media/` untuk fail asal, `thumbs/` untuk pratonton.

## Bina

Perlu Node 24, JDK 21 dan Android SDK 37.

```sh
npm install
npm run dev      # dalam pelayar
npm test
npm run apk      # android/app/build/outputs/apk/release/app-release.apk
```

### Kunci tandatangan

Setiap versi mesti ditandatangani dengan **kunci yang sama**. Kalau tidak, Android menolak kemas kini, dan membuang app lama akan memadam jurnal. Letak `android/keystore.properties` (tidak masuk Git):

```properties
storeFile=/laluan/ke/timeless-journey.jks
storePassword=...
keyAlias=journal
keyPassword=...
```

Tanpa fail ini, build guna kunci debug komputer itu.

## Model suara

Model tu ialah `mesolitica/malaysian-whisper-small-v3` dari Hugging Face. APK tak bawa model tu, supaya kecil dan senang dihantar. App download sendiri (484 MB, sekali) dari Hugging Face, dan `VoiceFile.java` tukar terus ke format ggml `q5_0` (175 MB) sambil download, lepas tu semak SHA-256. `assets/talk/plan.bin` ialah semua bahagian model yang tak ada dalam download tu; cara buatnya ada dalam `tools/speech` (`convert.py`, alat `quantize` whisper.cpp, kemudian `plan.py`). Enjinnya (whisper.cpp 1.8.5) dimuat turun sendiri masa bina; perlu NDK 29.0.14206865 dan CMake 3.31.6.
