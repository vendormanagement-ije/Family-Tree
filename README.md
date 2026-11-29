# 🌳 Family Tree Builder

Aplikasi silsilah dan foto keluarga yang bisa dipasang di HP. Tanpa proses build.

> **Penting:** sejak versi aplikasi, `index.html` membutuhkan `cloud.js`, `studio.js`, `bg.js`, `extra.css`, `sw.js`, `manifest.webmanifest`, dan folder `icons`. Unggah semuanya.

## Fitur baru

- **🪄 Ganti Latar Foto:** potong latar foto, lalu ganti dengan latar sesuai tema (Pemandangan, Stiker, Studio, atau Warna polos).
  - Dibuka dari form **Edit** anggota, dari **Studio Bingkai**, atau dari menu **✨ Fitur**.
  - **🤖 Potong otomatis** memakai [MediaPipe Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter/web_js). Saat pertama dipakai, pustaka diunduh dari `cdn.jsdelivr.net` dan model dari `huggingface.co`, setelah Anda menyetujui. Foto diproses di perangkat; kode aplikasi ini tidak mengunggahnya. Dirancang untuk mengenali orang, paling baik pada foto jarak dekat; foto rombongan yang jauh bisa kurang rapi.
  - **🎯 Latar polos** untuk foto berlatar satu warna. Tidak mengunduh apa pun.
  - Kuas **Hapus** dan **Pulihkan** untuk merapikan; orangnya bisa digeser dan diubah ukurannya.
  - Latar yang sudah diganti menjadi bagian dari foto. Mengganti tema pohon tidak mengubah latar foto yang sudah disimpan.

- **📲 Bisa dipasang di HP** (PWA). Setelah sekali dibuka dari alamat https, tetap bisa dibuka tanpa internet.
  - Android (Chrome): **✨ Fitur → Pasang di HP**, atau menu ⋮ → *Instal aplikasi*.
  - iPhone/iPad (Safari): tombol Bagikan → *Tambahkan ke Layar Utama*. Simpan cadangan dulu: penyimpanan aplikasi bisa terpisah dari Safari.
- **☁️ Isi Bersama** lewat Google Apps Script dan Google Drive. Lihat [apps-script/PANDUAN.md](apps-script/PANDUAN.md).
- **🖼️ Studio Bingkai:** satu foto, foto keluarga, dan kolase 2–9 foto (5 tata letak, 4 ukuran, semua tema). Hasil berupa JPG.
- **🎞️ Slideshow** bertema dengan transisi, keterangan, acak, musik dari perangkat, geser jari, dan layar penuh.
- **🌈 Google Photos:** pilih foto untuk slideshow atau bingkai. Perlu persiapan; lihat panduan yang sama.
- **Penyimpanan lebih lega:** data di perangkat kini memakai IndexedDB. Data lama dipindahkan otomatis. Batasnya mengikuti ruang kosong dan aturan browser. Tetap buat cadangan secara berkala.

Foto yang dimasukkan ke Studio, Slideshow, atau Google Photos tidak disimpan setelah aplikasi ditutup. Simpan hasil bingkainya.

## Fitur silsilah

- Susun pohon dari satu kotak: tambah ke atas, bawah, kiri, dan kanan.
- Tombol **+** langsung membuat kotak kosong. Foto, nama, posisi, dan tahun bisa diisi belakangan.
- Pilihan **2 pasang Kakek–Nenek** (pihak Ayah dan pihak Ibu).
- **Foto dummy** siluet untuk kotak tanpa foto. Bentuknya mengikuti posisi (kakek, nenek, ayah, ibu, anak, bayi), warna dan aksesorinya mengikuti tema. Bila posisi tidak menunjukkan jenisnya (misalnya "Anak" atau "Adik"), siluet bisa dipilih di form **Edit**.
- Menyimpan **beberapa keluarga** (Keluarga A, B, C, dan seterusnya).
- **Simpan online** dan **link berbagi per keluarga**, dengan mode lihat untuk penerima.
- Nama, posisi, dan tahun tampil **utuh**; tinggi kotak menyesuaikan teks terpanjang.
- Foto besar berbentuk **kotak bersudut membulat**, dengan editor **geser, zoom, dan putar** untuk menempatkan wajah. Tombol **✥ Atur Posisi** membuka editor lagi. Setelah kotak disimpan, yang tersimpan hanya hasil potongannya; untuk mengambil bagian lain dari foto asli, unggah ulang fotonya.
- Tema umum: Klasik, Modern, Gelap, Alam, Sakura, Laut, Royal.
- Tema anak: Mobil JDM, Binatang, Dinosaurus, Super Hero, Tim GTA, Stroberi, Mobil Rally, Konstruksi, Barbie.
- Unduh **PDF** (A4, A3, ukuran penuh) atau **PNG**.
- Tampilan untuk desktop maupun HP.

## Simpan online dan bagikan link per keluarga

GitHub Pages tidak punya database. **Simpan online** berarti menulis file ke repository Anda:

- `keluarga/<id>.json` berisi satu keluarga. Link-nya: `https://NAMA-USER.github.io/NAMA-REPO/?k=<id>`
- `keluarga/daftar.json` berisi daftar keluarga yang tampil untuk pengunjung halaman utama.

Hanya keluarga yang Anda simpan online yang masuk ke repository.

Buka keluarganya, lalu tekan **🔗 Bagikan** (atau tombol 🔗 di daftar menu Keluarga).

### Cara 1: otomatis dengan token

1. Di GitHub buka **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. *Repository access*: **Only select repositories**, pilih repository silsilah saja.
3. *Permissions*: **Contents → Read and write**. Beri masa berlaku (expiration).
4. Di dialog Bagikan, buka **Pengaturan GitHub**, isi nama pengguna, nama repository, branch, dan token.
5. Tekan **Simpan online sekarang**. Tunggu 1–2 menit, lalu bagikan link-nya.

Setelah mengubah pohon, tekan **Perbarui versi online**. Link tetap sama.

**Keamanan token:** token memberi hak mengubah isi repository. Jangan bagikan ke siapa pun. Centang "Ingat token" hanya di perangkat pribadi: token disimpan di browser, dan halaman lain di `NAMA-USER.github.io` yang sama dapat membacanya. Gunakan **Lupakan token** untuk menghapusnya dari perangkat, atau cabut token di GitHub bila bocor.

### Cara 2: unggah manual (tanpa token)

1. Di dialog Bagikan, buka **Tanpa token: unggah file secara manual**.
2. Unduh **file keluarga** dan **daftar.json**.
3. Di repository, buka folder `keluarga`, pilih **Add file → Upload files**, unggah kedua file, lalu **Commit changes**. Jangan ubah nama file.

Unggah dan tunggu situs diperbarui sebelum menyiapkan keluarga berikutnya, supaya `daftar.json` tetap lengkap.

### Link cepat (tanpa upload)

**Buat & salin link cepat** memasukkan isi pohon ke dalam link. Foto asli tidak ikut, dan link tidak berubah bila pohon diedit. Halaman utamanya tetap harus sudah online di GitHub Pages. Pohon besar menghasilkan link yang sangat panjang.

### Yang dilihat penerima link

Penerima masuk **Mode lihat**: bisa menggeser, zoom, dan mengunduh PDF, tetapi tidak bisa mengubah data online. Tombol **Salin & edit** membuat salinan di perangkat mereka sendiri.

Pengunjung baru yang membuka halaman utama (tanpa `?k=`) melihat daftar keluarga di `daftar.json`. Perangkat yang sudah punya data sendiri langsung membuka editor.

> **Perhatian privasi:** link bukan pengaman. Siapa pun yang membuka situs atau repository publik dapat melihat semua keluarga yang disimpan online, termasuk foto. **Hapus dari publik** menghapus file, tetapi riwayat (history) repository masih menyimpan versi lama. Minta izin anggota keluarga sebelum menyimpan online.

## Upload ke GitHub Pages

1. **Ekstrak** file ZIP terlebih dahulu. GitHub tidak mengekstraknya secara otomatis.
2. Buat repository baru di GitHub.
3. Pilih **Add file → Upload files**, tarik **semua isi hasil ekstrak** (file dan folder `icons`, `keluarga`, `apps-script`), lalu **Commit changes**. `index.html` harus berada di folder paling luar repository.
4. Buka **Settings → Pages**. Pada *Source* pilih **Deploy from a branch**, branch **main**, folder **/ (root)**, lalu **Save**.
5. Tunggu beberapa menit. Alamatnya: `https://NAMA-USER.github.io/NAMA-REPO/`

`.nojekyll` bersifat opsional.

Untuk memperbarui versi lama, unggah semua file baru ke repository yang sama (isi folder `keluarga` di repository jangan dihapus). Data keluarga di browser tetap ada selama alamat situsnya tidak berubah. Sebagai jaga-jaga, simpan cadangan dulu.

## Cara pakai

| Aksi | Caranya |
|---|---|
| Tambah orang tua / kakek-nenek | Tekan **+** di atas, lalu pilih |
| Tambah anak | Tekan **+** di bawah |
| Tambah pasangan / saudara | Tekan **+** di kiri atau kanan, lalu pilih |
| Isi data | Tekan **✎** atau klik 2× pada kotak |
| Hapus kotak | Tekan **✕** |
| Pindahkan kotak | Tarik kotaknya |
| Geser / zoom | Tarik latar belakang, scroll mouse, atau cubit di HP |
| Ganti judul | Klik judul di bagian atas |
| Ganti tema | Menu tema di bagian atas |
| Batalkan perubahan | **Undo** atau Ctrl+Z (berlaku untuk keluarga yang sedang dibuka) |
| Unduh | Tombol **Unduh** |

### Di HP

- Ketuk kotak, lalu pakai bar tombol di bawah layar: **Ortu, Anak, Kiri, Kanan, Edit, Hapus**.
- Geser dengan satu jari, cubit dengan dua jari untuk zoom.
- Untuk memindahkan kotak: ketuk dulu sampai terpilih, lalu tarik.

## Beberapa keluarga

Tekan tombol **📁 Keluarga**:

| Aksi | Caranya |
|---|---|
| Buat keluarga baru | Ketik namanya, lalu **＋ Buat** |
| Pindah keluarga | Tekan nama keluarga di daftar |
| Ganti nama | Buka keluarganya, lalu klik judul di bagian atas |
| Duplikat | Tombol **⧉** |
| Hapus | Tombol **🗑** (tidak bisa di-Undo) |
| Kosongkan pohon | **Kosongkan pohon yang dibuka** |

Setiap keluarga punya judul, keterangan, tema, dan pohon sendiri.

## Penyimpanan dan cadangan

Data tersimpan otomatis **hanya di browser yang dipakai**, tidak ikut terunggah ke GitHub. Menghapus data situs di browser akan menghapus semua keluarga, jadi simpan cadangan secara rutin.

Data disimpan di IndexedDB, yang jauh lebih lega daripada penyimpanan versi lama. Batasnya bergantung pada ruang kosong dan browser. Jika penuh, muncul peringatan.

Di menu **Keluarga**, bagian **Cadangan file**:

- **Simpan keluarga yang dibuka:** satu file `.json` untuk keluarga itu.
- **Simpan semua keluarga:** file `data.json` berisi semua keluarga.
- **Buka file cadangan:** isi file ditambahkan sebagai keluarga baru, tanpa menimpa keluarga yang sudah diisi. Membuka file yang sama dua kali menghasilkan dua salinan.

### Menampilkan silsilah ke pengunjung website

Unggah `data.json` ke repository, satu folder dengan `index.html`.

- Nama file harus persis `data.json`. Jika browser menamainya `data (1).json`, ganti namanya dulu.
- Browser yang sudah punya data sendiri tetap menampilkan data lokalnya. Untuk melihat isi `data.json` terbaru, gunakan jendela samaran (incognito).
- Editan pengunjung tidak mengubah data di GitHub.

> **Perhatian privasi:** situs GitHub Pages umumnya dapat dibuka siapa saja. Jika `data.json` diunggah, nama, tahun lahir, dan foto **semua keluarga di dalamnya** bisa dilihat publik. Pastikan anggota keluarga tidak keberatan.

## Catatan

- Font tema anak diambil dari Google Fonts. Tanpa internet, halaman memakai font bawaan perangkat.
- Stiker digambar di dalam file ini, tanpa memakai logo atau karakter resmi merek mana pun.
